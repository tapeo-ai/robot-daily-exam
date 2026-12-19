"""One uninterrupted office review day using the public 1204/nav robot client."""

import json
import sys

sys.path.insert(0, "/opt/factory")
from client import Env

SUN = "ms_suns_desk_by_the_entrance"
TABLE = "meeting_table"
SOUTH_STAND = [3.92, -15.93, 180]
HOLD = "supply_counter_by_the_pantry"
LI = "lis_desk"

# Map metres, for the shipped day-one layout (world seed 821, robot seed 1).
# Each pickup is calibrated to where the preceding release settled.
NORTH = (3.35, -15.38, 0.779)
SOUTH = (3.35, -15.79, 0.779)
BUFFER = (5.79, -15.25, 0.779)
ROUTE = (
    ((SUN, (3.272, -1.210, 0.809), TABLE, NORTH),),
    ((SUN, (3.280, -1.074, 0.809), SOUTH_STAND, SOUTH),),
    ((TABLE, (3.345, -15.343, 0.783), HOLD, BUFFER),),
    ((SOUTH_STAND, (3.351, -15.796, 0.779), TABLE, NORTH),),
    ((HOLD, (5.836, -15.225, 0.783), SOUTH_STAND, SOUTH),),
    (
        (TABLE, (3.328, -15.363, 0.779), LI, (3.25, -8.58, 0.809)),
        (SOUTH_STAND, (3.365, -15.837, 0.779), HOLD, BUFFER),
    ),
)


def log(action, payload):
    print(json.dumps({"action": action, **{k: v for k, v in payload.items() if k != "state"}}), flush=True)


def require(condition, action):
    if not condition:
        raise RuntimeError(action + " failed")


def move(env, action, xyz, *, frame="map", speed=0.12):
    response = env.move_eef(xyz, frame=frame, approach="top", side="right", speed=speed)
    log(action, response)
    require(response["ok"] or response.get("off_m", 1) <= 0.040, action)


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
    go(env, "navigate to pickup", source)
    jaw(env, "open at pickup", 0.10)
    move(env, "above pickup", [x, y, z + 0.18])
    move(env, "descend to pickup", [x, y, z], speed=0.05)
    require(0.023 < jaw(env, "grasp", 0.0) < 0.097, "grasp")
    move(env, "lift", [x, y, z + 0.19], speed=0.05)
    require(jaw(env, "confirm lift", 0.0) >= 0.023, "confirm lift")
    # Release with a little vertical clearance above the target.
    tz += 0.009
    move(env, "carry posture", [0.50, -0.16, 1.03], frame="robot")
    go(env, "navigate to destination", destination, carrying=True)
    require(jaw(env, "confirm carry", 0.0) >= 0.023, "confirm carry")
    move(env, "above placement", [tx, ty, tz + 0.19])
    move(env, "descend to placement", [tx, ty, tz], speed=0.05)
    jaw(env, "release", 0.10)
    move(env, "retract", [tx, ty, tz + 0.19])
    require(any(c["id"] == request_id and c["status"] == "active" for c in env.chores()), request_id)


def main():
    env = Env("http://world:8875")
    for index, transfers in enumerate(ROUTE, 1):
        request = f"d1_{index:02d}"
        wait_for_request(env, request)
        log("begin", env.chore_begin(request))
        for transfer in transfers:
            deliver(env, request, *transfer)
        log("handoff", env.chore_done(request))

    for _ in range(18):
        clock = env.clock()
        if clock.get("day_over"):
            log("end of day", clock)
            return
        env.chores()
        env.wait()
    raise RuntimeError("Day did not finish after six requests")


if __name__ == "__main__":
    main()
