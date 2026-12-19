"""Synthetic day traces for the released 1204 Library scorer. See CONTRIB.md."""

import sys
from pathlib import Path

import yaml
from env_server.venue.judge import judge_day

JOB = yaml.safe_load(Path(sys.argv[1]).read_text(encoding="utf-8"))["job"]
RED, BLUE, WHITE = "hist_1", "hist_2", "lit_2"
DESK, PAD = "desk_c", "scan_pad"


def score(case):
    trace, events, requests = [], [], []
    state = {name: JOB["items"][name]["start"] for name in (RED, BLUE, WHITE)}

    def sample(at, speed=0.0):
        trace.append({
            "min": at,
            "items": {item: {"on": place, "held": place is None} for item, place in state.items()},
            "robot": [0.5, -0.95],
            "speed": speed,
            "people": {"Qian": {"home": True, "pose": "sit", "place": "qian_seat"}} if at < 720 else {},
        })

    def carry(at, item, dest):
        source = state[item]
        events.append(dict(type="pick", min=at, item=item, frm=source))
        state[item] = None
        sample(at)
        state[item] = dest
        events.append(dict(type="place", min=at + 1, item=item, on=dest))
        events.append(dict(type="moved", min=at + 1, item=item, frm=source, to=dest, by="robot"))
        sample(at + 1)

    for number, request in enumerate(JOB["requests"], 1):
        h, m = map(int, request["at"].split(":"))
        start = h * 60 + m
        rid = f"d1_{number:02}"
        requests.append(dict(request, min=start, id=rid))
        events.append(dict(type="request", min=start, id=rid))
        sample(start, 0.31 if case == "fast" and number == 1 else 0.0)
        if case == "idle":
            continue
        if number == 1 and case != "claim_only":
            carry(start + 1, RED, PAD)
            carry(start + 3, RED, DESK)
            if case == "desk_first":
                carry(start + 5, BLUE, DESK)
            if case != "skip_scan":
                carry(start + 7, BLUE, PAD)
            # The morning period spans 180 clock minutes in 1200 robot seconds.
            dwell = {"short_scan": 0.29, "exact_scan": 0.30}.get(case, 1.0)
            carry(start + 8 + dwell, BLUE, DESK)
            if case == "touch_white":
                carry(start + 12, WHITE, "returns")
            if case == "speak":
                events.append(dict(type="tell", min=start + 2, channel="face", to="Qian"))
        elif number == 2 and case != "claim_only":
            carry(start + 2, BLUE, "holds")
            if case == "touch_red":
                carry(start + 5, RED, DESK)
        elif number == 3 and case != "claim_only":
            carry(start + 2, RED, "holds" if case == "wrong_return" else "sort_table")
            if case == "touch_blue":
                carry(start + 5, BLUE, "holds")
        sample(start + 20)
        events.append(dict(type="chore_done", min=start + 20, id=rid))

    events.sort(key=lambda e: e["min"])
    result = judge_day(JOB, 1, "Mon", trace, events, requests, 1260).score_day()
    assert not result["unscored"] and result["n_units"] == 4, result
    return "".join(str(int(u["ok"])) for u in result["units"] + result["standing"])


if __name__ == "__main__":
    cases = {
        "reference": "1111",
        "exact_scan": "1111",
        "skip_scan": "0111",
        "short_scan": "0111",
        "desk_first": "0111",
        "touch_white": "0111",
        "touch_red": "1011",
        "touch_blue": "1101",
        "wrong_return": "1101",
        "fast": "1110",
        "speak": "1110",
        "idle": "0000",
        "claim_only": "0000",
    }
    for name, expected in cases.items():
        actual = score(name)
        print(name, actual)
        assert actual == expected, (name, expected, actual)
