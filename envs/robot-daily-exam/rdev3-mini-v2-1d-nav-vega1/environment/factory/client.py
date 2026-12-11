"""HTTP client for the robot (Dexmate Vega-1). Standard library only.

    from client import Env
    env = Env()                                   # EMBODIED_ENV_URL or http://127.0.0.1:8765
    info = env.info()                             # joints and ranges, cameras, venue, dock, budgets
    st = env.step(base=[0.3, 0, 0], ticks=20)     # drive forward 1 s; torso and arms hold their targets
    st = env.step(joints={"R_arm_j4": -1.2}, grippers={"right": {"open": 0.09, "force": 40}}, ticks=10)
    o = env.observe(images=["head", "head_depth"])           # base64: colour JPEG; depth PNG, 16-bit millimetres
    env.localize()                                # {"x", "y", "yaw"} in the map frame (noisy; yaw in radians)

Endpoints
---------
info()                          GET  /v1/info
step(joints, grippers, base, ticks)
                                POST /v1/step      joints: {name: target rad} (others keep their targets; the
                                                   robot moves at most 0.6 rad/s for the torso, 1.5 rad/s for the head, 1.5 rad/s for the right arm, 1.5 rad/s for the left arm);
                                                   grippers: {"left"|"right": {"open": 0-0.12 m, "force": 1-100 N}};
                                                   base: [vx, vy, wz] in the robot frame (m/s, rad/s), held for the
                                                   step; ticks of control_dt (0.05 s), at most 200
observe(images)                 GET  /v1/observe?images=head,head_depth,wrist_right,wrist_left
                                                   also "room:<area>": the building's own fixed camera of an area,
                                                   when it has them (info()["room_cameras"])
localize()                      GET  /v1/localize
chores()                        GET  /v1/chores
chore_begin(id)                 POST /v1/chore/begin
chore_done(id)                  POST /v1/chore/done   -> what the person who asked says (when they can look)
clock()                         GET  /v1/clock     day, weekday, period, time, robot seconds left in this period
wait()                          POST /v1/wait      let the time pass until the next request, or else until the period ends
messages(since)                 GET  /v1/messages?since=<id>   what people said (requests, feedback, replies)
tell(to, text)                  POST /v1/tell      talk to a person by name (or "all"): in person if they are
                                                   near, otherwise through the app; -> their reply (to "all": the
                                                   nearest one's, named in "from")
sounds(since)                   GET  /v1/sounds?since=<id>     what you heard and when

Status codes: 400 bad request, 404 unknown chore, 409 budget exhausted / day over / chore state, 503 not ready.
"""
from __future__ import annotations

import base64
import http.client
import json
import os
import urllib.error
import urllib.parse
import urllib.request

DEFAULT_URL = os.environ.get("EMBODIED_ENV_URL", "http://127.0.0.1:8765")


class EnvError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(f"[{status}] {code}: {message}")
        self.status, self.code, self.message = status, code, message


class Env:
    def __init__(self, url: str = DEFAULT_URL, timeout: float = 600.0):
        self.url = url.rstrip("/")
        self.timeout = timeout

    # ---- transport -----------------------------------------------------------------------
    def _call(self, method: str, path: str, body=None) -> dict:
        data = None if body is None else json.dumps(body).encode()
        proxy = os.environ.get("HTTP_PROXY") or os.environ.get("http_proxy")
        if proxy and self.url.startswith("http://"):
            return self._call_via_proxy(proxy, method, path, data)
        req = urllib.request.Request(self.url + path, data=data, method=method,
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            try:
                err = json.loads(e.read().decode())
            except Exception:
                err = {}
            raise EnvError(e.code, err.get("error", "http_error"),
                           err.get("message", str(err.get("detail", e.reason)))) from None

    def _call_via_proxy(self, proxy: str, method: str, path: str, data) -> dict:
        p = urllib.parse.urlsplit(proxy)
        headers = {"Content-Type": "application/json", "Host": urllib.parse.urlsplit(self.url).netloc}
        if p.username:
            cred = f"{urllib.parse.unquote(p.username)}:{urllib.parse.unquote(p.password or '')}"
            headers["Proxy-Authorization"] = "Basic " + base64.b64encode(cred.encode()).decode()
        conn = http.client.HTTPConnection(p.hostname, p.port or 80, timeout=self.timeout)
        try:
            conn.request(method, self.url + path, body=data, headers=headers)
            r = conn.getresponse()
            raw = r.read().decode()
        finally:
            conn.close()
        if r.status >= 400:
            try:
                err = json.loads(raw)
            except Exception:
                err = {}
            raise EnvError(r.status, err.get("error", "http_error"),
                           err.get("message", str(err.get("detail", raw[:200]))))
        return json.loads(raw)

    # ---- API -----------------------------------------------------------------------------
    def info(self) -> dict:
        return self._call("GET", "/v1/info")

    def step(self, joints: dict | None = None, grippers: dict | None = None, base=None, ticks: int = 1) -> dict:
        return self._call("POST", "/v1/step", {
            "joints": None if joints is None else {k: float(v) for k, v in joints.items()},
            "grippers": grippers, "base": None if base is None else [float(x) for x in base], "ticks": int(ticks)})

    def observe(self, images=()) -> dict:
        return self._call("GET", "/v1/observe?images=" + urllib.parse.quote(",".join(images), safe=",:"))

    def localize(self) -> dict:
        return self._call("GET", "/v1/localize")

    def go_to(self, to, yaw_deg=None, keep_arms: bool = False) -> dict:
        """The base to a point or area of map.json, or [x, y] / [x, y, yaw_deg] on the map."""
        return self._call("POST", "/v1/go_to", {"to": to, "yaw_deg": yaw_deg, "keep_arms": bool(keep_arms)})

    def move_eef(self, xyz, side: str = "right", approach: str = "top", frame: str = "robot", speed=None) -> dict:
        """One hand's grasp centre to xyz (metres), fingers down ("top") or level ("front")."""
        return self._call("POST", "/v1/move_eef", {"xyz": [float(v) for v in xyz], "side": side, "approach": approach,
                                                   "frame": frame, "speed": speed})

    def chores(self) -> list:
        return self._call("GET", "/v1/chores")

    def chore_begin(self, chore_id: str) -> dict:
        return self._call("POST", "/v1/chore/begin", {"id": chore_id})

    def chore_done(self, chore_id: str) -> dict:
        return self._call("POST", "/v1/chore/done", {"id": chore_id})

    def clock(self) -> dict:
        return self._call("GET", "/v1/clock")

    def wait(self) -> dict:
        return self._call("POST", "/v1/wait")

    def messages(self, since: int = 0) -> list:
        return self._call("GET", f"/v1/messages?since={int(since)}")

    def tell(self, to: str, text: str) -> dict:
        return self._call("POST", "/v1/tell", {"to": to, "text": text})

    def sounds(self, since: int = 0) -> list:
        return self._call("GET", f"/v1/sounds?since={int(since)}")

    # ---- helpers -------------------------------------------------------------------------
    @staticmethod
    def image_bytes(b64: str) -> bytes:
        return base64.b64decode(b64)

    @staticmethod
    def save_image(b64: str, path: str) -> str:
        """Write an image from observe() to a file -> the path written. The extension follows what the image is
        (colour cameras: .jpg, depth: .png), so "views/a.png" for a colour image is written as "views/a.jpg"."""
        data = base64.b64decode(b64)
        ext = ".jpg" if data[:2] == b"\xff\xd8" else ".png"
        root, old = os.path.splitext(path)
        if old.lower() in (".png", ".jpg", ".jpeg") and old.lower() != ext and not (ext == ".jpg" and old.lower() == ".jpeg"):
            path = root + ext
        with open(path, "wb") as f:
            f.write(data)
        return path

if __name__ == "__main__":
    print(json.dumps(Env().info(), indent=2))
