"""Append-only run records on the env side (never inside the subject workspace).

runs/<run_id>/env/
  api_log.jsonl          every public API call: ts, seq, endpoint, request, response, ticks
  admin_log.jsonl        every admin call
  trace.jsonl            privileged per-tick state (true q, tool, cube, applied command)
  blobs/<sha1>.png       images referenced from api_log as "blob:<sha1>"
  submissions/body_model_v<k>.json
  tasks.jsonl            finished task attempts with judge details
  perturbations.jsonl    body changes (tick, kind, params)
  ground_truth_v<n>.json, model_snapshot_v<n>.xml   (v0 at session start, +1 per perturbation)
"""
from __future__ import annotations

import base64
import hashlib
import os
import json
import time
from pathlib import Path

import cv2
import numpy as np


class _Enc(json.JSONEncoder):
    def default(self, o):
        if isinstance(o, np.ndarray):
            return o.tolist()
        if isinstance(o, (np.floating, np.integer)):
            return o.item()
        if isinstance(o, (np.bool_,)):
            return bool(o)
        return super().default(o)


def dumps(o) -> str:
    return json.dumps(o, cls=_Enc, separators=(",", ":"))


class Recorder:
    def __init__(self, run_dir: Path):
        self.dir = Path(run_dir) / "env"
        (self.dir / "blobs").mkdir(parents=True, exist_ok=True)
        (self.dir / "submissions").mkdir(exist_ok=True)
        self._files = {}
        self.seq = 0

    def _f(self, name):
        if name not in self._files:
            self._files[name] = open(self.dir / name, "a", buffering=1)
        return self._files[name]

    def append(self, name: str, rec: dict):
        self._f(name).write(dumps(rec) + "\n")

    def write_json(self, rel: str, obj):
        p = self.dir / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(obj, cls=_Enc, indent=2))
        return p

    def write_text(self, rel: str, text: str):
        (self.dir / rel).write_text(text)

    # ---- images --------------------------------------------------------------------------
    def encode_png(self, rgb: np.ndarray) -> tuple[str, str]:
        """-> (base64 image for the response, blob ref for the log). The log keeps the lossless PNG. The response
        carries a colour image as JPEG (quality 90, about an eighth of the PNG's bytes: a harness that puts every
        image it looks at into its model's context reaches a provider's request-size limit after a few dozen PNGs)
        and a depth image (2-D, 16-bit millimetres) as PNG."""
        ok, buf = cv2.imencode(".png", rgb if rgb.ndim == 2 else rgb[:, :, ::-1])   # 2-D = 16-bit depth (mm)
        data = buf.tobytes()
        h = hashlib.sha1(data).hexdigest()
        p = self.dir / "blobs" / f"{h}.png"
        if not p.exists():
            p.write_bytes(data)
        if rgb.ndim == 3 and os.environ.get("RDE_COLOUR_PNG") != "1":
            data = cv2.imencode(".jpg", rgb[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes()
        return base64.b64encode(data).decode(), f"blob:{h}"

    def log_call(self, stream: str, endpoint: str, request, response, status: int,
                 tick_before: int, tick_after: int, t0: float, blob_map: dict | None = None):
        self.seq += 1
        resp = response
        if blob_map:  # replace base64 images by blob refs in the log copy
            resp = json.loads(dumps(response))
            for cam, ref in blob_map.items():
                resp.get("images", {})[cam] = ref
        self.append(stream, {
            "seq": self.seq, "ts": t0, "latency_ms": round((time.time() - t0) * 1000, 2),
            "endpoint": endpoint, "status": status, "request": request, "response": resp,
            "tick_before": tick_before, "tick_after": tick_after,
        })

    def close(self):
        for f in self._files.values():
            f.close()
        self._files.clear()
