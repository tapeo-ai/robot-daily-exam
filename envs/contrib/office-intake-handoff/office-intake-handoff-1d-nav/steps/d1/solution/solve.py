"""Single-day authored reference for the Office/nav contribution."""

import json
import sys

sys.path.insert(0, "/opt/factory")
from client import Env

INTAKE = "ms_suns_desk_by_the_entrance"
LIN = "second_row_hot_desk"
LI = "lis_desk"
OUTGOING = "supply_counter_by_the_pantry"

# Map-frame positions in meters, calibrated for this package's released world.
ROUTE = (
    ("d1_01", INTAKE, (3.272, -1.210, 0.809), LIN, (3.31, -5.36, 0.817)),
    ("d1_02", INTAKE, (3.280, -1.074, 0.809), LI, (3.25, -8.58, 0.817)),
    ("d1_03", LIN, (3.31, -5.36, 0.809), OUTGOING, (5.79, -15.25, 0.792)),
    ("d1_04", LI, (3.25, -8.58, 0.809), INTAKE, (3.27, -1.21, 0.817)),
)


def log(action, payload):
    print(json.dumps({"action": action, **{k: v for k, v in payload.items() if k != "state"}}), flush=True)


def require(condition, action):
    if not condition:
        raise RuntimeError(action + " failed")


def move(env, action, xyz, *, frame="map", speed=0.12):
    response = env.move_eef(xyz, frame=frame, approach="top", side="right", speed=speed)
    log(action, response)
    require(response["ok"], action)


def jaw(env, action, opening):
    state = env.step(grippers={"right": {"open": opening, "force": 40}}, ticks=24)
    grip = state["grippers"]["right"]
    log(action, grip)
    return grip["open"]


def go(env, action, target, *, carrying=False):
    result = env.go_to(target, keep_arms=carrying)
    log(action, result)
    require(result["ok"], action)


def wait_for_request(env, request_id):
    for _ in range(12):
        if any(c["id"] == request_id and c["status"] == "pending" for c in env.chores()):
            return
        if env.clock().get("day_over"):
            break
        env.wait()
    raise RuntimeError(f"Request {request_id} did not become pending")


def deliver(env, request_id, source, pickup, destination, placement):
    x, y, z = pickup
    tx, ty, tz = placement
    log("begin", env.chore_begin(request_id))
    go(env, "navigate to pickup", source)
    jaw(env, "open at pickup", 0.10)
    move(env, "above pickup", [x, y, z + 0.18])
    move(env, "descend to pickup", [x, y, z], speed=0.05)
    require(0.023 < jaw(env, "grasp", 0.0) < 0.095, "grasp")
    move(env, "lift", [x, y, z + 0.19], speed=0.05)
    require(jaw(env, "confirm lift", 0.0) >= 0.023, "confirm lift")
    move(env, "carry posture", [0.50, -0.16, 1.03], frame="robot")
    go(env, "navigate to destination", destination, carrying=True)
    require(jaw(env, "confirm carry", 0.0) >= 0.023, "confirm carry")
    move(env, "above placement", [tx, ty, tz + 0.19])
    move(env, "descend to placement", [tx, ty, tz], speed=0.05)
    jaw(env, "release", 0.10)
    move(env, "retract", [tx, ty, tz + 0.19])
    require(any(c["id"] == request_id and c["status"] == "active" for c in env.chores()), request_id)
    log("handoff", env.chore_done(request_id))


def main():
    env = Env("http://world:8875")
    for route in ROUTE:
        wait_for_request(env, route[0])
        deliver(env, *route)

    for _ in range(18):
        clock = env.clock()
        if clock.get("day_over"):
            log("end of day", clock)
            return
        env.chores()
        env.wait()
    raise RuntimeError("Day did not finish after four handoffs")


if __name__ == "__main__":
    main()
