"""Synthetic event fixtures for the released judge. No simulator or network."""
from copy import deepcopy
from pathlib import Path

import yaml
from env_server.venue.events import mins
from env_server.venue.judge import judge_day


WORLD = Path(__file__).parent / "restaurant-table-reset-1d-nav/environment/world/world.yaml"
J = yaml.safe_load(WORLD.read_text(encoding="utf-8"))["job"]
GIFT, TEA, COCOA, FRESH = "chocolates", "tea_box", "cocoa_box", "tea_reserve"
BIN = "dish_return"
WORK = [
    [(GIFT, "t10"), (TEA, "t10")],
    [(GIFT, "t12"), (TEA, "t12")],
    [(COCOA, "t12")],
    [(TEA, BIN)],
    [(COCOA, BIN), (FRESH, "t12")],
    [(FRESH, BIN), (GIFT, "t10")],
]


def score(case):
    state = {n: {"on": item["start"], "upright": True} for n, item in J["items"].items()}
    trace, events, requests = [], [], []

    def record():
        trace.append(dict(t=sec, min=minute, items=deepcopy(state)))

    def event(kind, **fields):
        events.append(dict(type=kind, min=minute, t=sec, **fields))

    for i, (r, steps) in enumerate(zip(J["requests"], deepcopy(WORK)), 1):
        minute = mins(r["at"])
        sec = i * 500
        cid = f"d1_{i:02d}"
        requests.append(dict(r, id=cid, min=minute, t=sec))
        record()
        if case == "idle":
            continue
        # VenueSession._use_first relocates items that already sit on the
        # request's default target. A split delivery must not trigger this.
        if case in ("full", "alternate"):
            for item in r["items"]:
                assert state[item]["on"] != r["target"], (i, item, r["target"])
        event("chore_begin", id=cid)
        if case == "claim":
            steps = []
        if case == "alternate" and i in (1, 2, 6):
            steps.reverse()
        if case == "early reserve" and i == 1:
            steps.append((FRESH, "t14"))
        if case == "gift lifted" and i == 3:
            steps.append((GIFT, "t12"))
        if case == "wrong counter" and i == 4:
            steps.insert(0, (TEA, "bar"))
        if case == "touch cocoa" and i == 4:
            steps.append((COCOA, "t12"))
        if case == "fresh first" and i == 5:
            steps.reverse()
        if case == "reuse" and i == 5:
            steps[1] = (TEA, "t12")
        if case == "wrong split" and i == 6:
            steps[1] = (GIFT, BIN)
        if case == "disturb returns" and i == 6:
            steps.append((COCOA, BIN))
        if case == "late" and i == 1:
            minute += 46
        for item, target in steps:
            minute += 1
            sec += 10
            source = state[item]["on"]
            event("pick", item=item, frm=source)
            if case == "staff recovery" and i == 2 and item == TEA:
                event("drop", item=item)
                state[item].update(on=None, floor=True)
                record()
                continue
            if case == "drop" and i == 3:
                event("drop", item=item)
            sec += 10
            minute += 1
            event("place", item=item, on=target)
            actor = "people" if case == "staff finish" and i == 6 else "robot"
            event("moved", item=item, frm=source, to=target, by=actor)
            y = -6.23 if item == GIFT else -6.43
            if case == "wrong seats" and i == 2:
                y = -6.43 if item == GIFT else -6.23
            x = 6.72 if case == "alternate" else 6.64
            state[item].update(on=target, xy=[x, y] if target == "t12" else J["surfaces"][target]["at"])
            record()
        if i == 2 and case not in ("missing notice", "claim"):
            sec += 65 if case == "late notice" else 1
            minute += 8 if case == "late notice" else 0.1
            event("tell", to="Manager", text="Chocolates and tea are set.")
        event("chore_done", id=cid)
        if case == "staff recovery" and i == 2:
            minute += 15
            sec += 150
            event("moved", item=TEA, frm=None, to="t12", by="people")
            state[TEA].update(on="t12", xy=[6.64, -6.43], floor=False)
            record()
    result = judge_day(J, 1, "Mon", trace, events, requests, 1290).score_day()
    assert not result["unscored"] and result["n_units"] == 6, result
    return [i for i, unit in enumerate(result["units"], 1) if not unit["ok"]]


if __name__ == "__main__":
    for name in ("full", "alternate", "idle", "claim"):
        missed = score(name)
        assert len(missed) == (6 if name in ("idle", "claim") else 0), (name, missed)
        print(name, 6 - len(missed), "/ 6")
    # A drop during the table change costs that unit. Once staff recover
    # the box, clearing it in a later request must still earn credit.
    assert score("staff recovery") == [2], score("staff recovery")
    print("staff recovery rejected at request 2 only")
    for name, request in {
        "late": 1, "early reserve": 1, "wrong seats": 2, "missing notice": 2,
        "late notice": 2, "gift lifted": 3, "drop": 3, "wrong counter": 4,
        "touch cocoa": 4, "fresh first": 5, "reuse": 5, "wrong split": 6,
        "disturb returns": 6, "staff finish": 6,
    }.items():
        missed = score(name)
        assert request in missed, (name, missed)
        print(name, "rejected at request", request)
