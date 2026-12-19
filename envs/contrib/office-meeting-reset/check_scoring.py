"""Synthetic scoring controls. Run in the 1204 world image with the meeting world YAML as argument."""

import copy
import sys
from pathlib import Path
from types import SimpleNamespace

import yaml
from env_server.venue.judge import judge_day
from env_server.venue.mind import VenueMind
from env_server.venue.world import VenueWorld

J = yaml.safe_load(Path(sys.argv[1]).read_text(encoding="utf-8"))["job"]
B, G, C = "prototype", "guest_gift", "cocoa_box"
T, H, L, S = "meeting_table", "supply_shelf", "li_desk", "sun_desk"
NORTH, SOUTH = [3.35, -15.38], [3.35, -15.79]
ROUTES = [
    [(B, T, NORTH)],
    [(G, T, SOUTH)],
    [(B, H, None)],
    [(G, T, NORTH)],
    [(B, T, SOUTH)],
    [(G, L, None), (B, H, None)],
]


def surface_for(place, xy):
    if place != T or xy is None:
        return place
    # Assume contact with this tabletop. Use the engine's region priority,
    # stubbing only the ray cast used to rule out other furniture.
    table = J["surfaces"][T]
    world = SimpleNamespace(surf=J["surfaces"], ray_down=lambda *args: (0, None))
    return VenueWorld.surface_at(world, xy, table["z"], {table["obj"]})


def check_seats():
    world = SimpleNamespace(surf=J["surfaces"], J=J)
    world.surface_words = lambda key: VenueWorld.surface_words(world, key)
    session = SimpleNamespace(W=world, broken=set(), _carrier=lambda _: None)
    mind = SimpleNamespace(s=session)
    assert set(J["groups"]["whole_table"]) == {T, "meeting_north", "meeting_south"}
    for side in ("north", "south"):
        surface = "meeting_" + side
        box = J["zones"][side + "_place"]["box"]
        assert world.surf[surface]["region"] == box
        for xy in [*box, world.surf[surface]["at"]]:
            assert surface_for(T, xy) == surface
    # Include the previously misreported handoff, the other seat and the gap.
    for xy, expected, words in [
        ([3.279, -15.347], "meeting_north", "north place"),
        (SOUTH, "meeting_south", "south place"),
        (world.surf[T]["at"], T, "outside both review places"),
        ([3.28, -15.50], T, "outside both review places"),
    ]:
        on = surface_for(T, xy)
        assert on == expected
        session._states = {G: dict(on=on, upright=True, floor=False, held=False)}
        description = VenueMind._place_words(mind, G)
        assert words in description and f"[{expected}]" in description, description
        print(xy, description)


def score(case):
    trace, events, requests = [], [], []
    state = {}

    def rest(item, place, xy=None):
        state[item] = {
            "on": place,
            "upright": True,
            "held": False,
            "floor": False,
            "xy": xy or J["surfaces"][place]["at"][:2],
        }

    def snap(m):
        trace.append({"min": m, "t": m * 10, "items": copy.deepcopy(state)})

    def event(m, kind, **data):
        events.append(dict(min=m, t=m * 10, type=kind, **data))

    def transfer(m, item, place, xy=None, actor="robot"):
        origin = state[item]["on"]
        place = surface_for(place, xy)
        if actor == "robot":
            event(m, "pick", item=item, frm=origin)
            event(m + 0.3, "place", item=item, on=place)
        event(m + 0.3, "moved", item=item, frm=origin, to=place, by=actor)
        rest(item, place, xy)
        snap(m + 0.4)

    for name, obj in J["items"].items():
        rest(name, obj["start"])
    snap(510)
    for i, (req, actions) in enumerate(zip(J["requests"], ROUTES), 1):
        h, m = map(int, req["at"].split(":"))
        at = 60 * h + m
        rid = f"d1_{i:02d}"
        requests.append(dict(req, id=rid, min=at, t=at * 10))
        # VenueSession._use_first returns items already on a request's
        # target surface to their start. Check the planned handoff states
        # before scoring so a same-table seat change stays feasible.
        if case in ("reference", "alternate", "idle"):
            assert all(state[name]["on"] != req["target"] for name in req["items"]), rid
        snap(at)
        event(at, "request", id=rid)
        if case == "idle":
            continue
        if case == "claim_only":
            event(at + 1, "chore_done", id=rid)
            continue
        if i == 6 and case == "late":
            at += 98
        if i == 6 and case == "reverse":
            actions = actions[::-1]
        if i == 6 and case == "omit_carton":
            actions = actions[:1]
        if i == 3 and case == "pickup_and_replace":
            transfer(at + 0.1, G, T, SOUTH)
        if i == 4 and case == "touch_cocoa":
            transfer(at + 0.1, C, T)
        if i == 5 and case == "dropped":
            event(at + 0.2, "drop", item=B)
        for k, (item, place, xy) in enumerate(actions, 1):
            if case == "staff_recovery" and i == 3:
                event(at + 1, "pick", item=B, frm=state[B]["on"])
                event(at + 1.3, "drop", item=B)
                state[B].update(on=None, floor=True)
                snap(at + 1.4)
                event(at + 2, "moved", item=B, frm=None, to=H, by="people")
                rest(B, H)
                snap(at + 2.1)
                continue
            if case == f"centre_{i}":
                xy = None
            if case == "pantry" and i == 3:
                place = "pantry"
            if case == "unchanged" and i == 4:
                continue
            if i == 4 and case == "previous_handoff":
                xy = [3.279, -15.347]
            if i == 4 and case == "reseat_south":
                xy = SOUTH
            if i == 4 and case == "just_outside":
                xy = [3.28, -15.50]
            if i == 4 and case == "wrong_pickup":
                rest(G, "meeting_north", NORTH)
                snap(at + 0.1)
            if case == "alternate" and xy:
                xy = [3.28, xy[1] - 0.02]
            if case == "wrong_desk" and i == 6 and item == G:
                place = S
            transfer(
                at + k,
                item,
                place,
                xy,
                "people" if case == "assisted" and i == 6 else "robot",
            )
        if case == "sideways" and i in (3, 5, 6):
            state[B]["upright"] = False
            snap(at + 2.8)
        event(at + 3, "chore_done", id=rid)
    snap(1110)
    result = judge_day(J, 1, "Mon", trace, events, requests, 1110).score_day()
    assert not result["unscored"] and result["n_units"] == 6, result
    return "".join(str(int(u["ok"])) for u in result["units"])


if __name__ == "__main__":
    check_seats()
    checks = {
        "reference": "111111",
        "alternate": "111111",
        "previous_handoff": "111111",
        "reseat_south": "111000",
        "just_outside": "111000",
        "wrong_pickup": "111011",
        "idle": "000000",
        "claim_only": "000000",
        "centre_1": "000111",
        "centre_2": "100011",
        "centre_4": "111000",
        "centre_5": "111100",
        "pantry": "110001",
        "pickup_and_replace": "110111",
        "touch_cocoa": "111011",
        "unchanged": "111000",
        "dropped": "111101",
        "reverse": "111110",
        "omit_carton": "111110",
        "assisted": "111110",
        "wrong_desk": "111110",
        "staff_recovery": "110111",
        "sideways": "110100",
        "late": "111110",
    }
    for case, expected in checks.items():
        got = score(case)
        print(case, got, "ok" if got == expected else "expected " + expected)
        assert got == expected, case
