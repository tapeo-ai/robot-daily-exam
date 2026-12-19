"""Fixed-seed reference, using only the public robot client and map coordinates."""
import json
import sys

sys.path.insert(0, "/opt/factory")
from client import Env

# Each station has a base pose (m, m, degrees) and a tabletop height (m).
PASS = ([3.82, -0.34, 285], 0.9)
BAR = ([6.70, -0.23, 270], 0.9)
FRONT = ([7.20, -2.85, 225], 0.74)
MIDDLE = ([7.15, -6.01, 225], 0.74)
BACK = ([7.22, -9.34, 225], 0.74)
RETURN = ([-1.60, -0.73, -90], 0.9)

# Pickup offsets account for settling after release. The tea boxes have the
# same geometry, but only the one from table 14 can be used at dinner.
GIFT_START = (PASS, 3.736, -0.802)
TEA_START = (PASS, 3.740, -0.945)
COCOA_START = (BAR, 6.707, -0.785)
REFILL_START = (BACK, 6.613, -9.582)
GIFT_FRONT = (FRONT, 6.66, -3.02)
TEA_FRONT = (FRONT, 6.65, -3.21)
GIFT_SEAT = (MIDDLE, 6.65, -6.23)
TEA_SEAT = (MIDDLE, 6.65, -6.43)
COCOA_SEAT = (MIDDLE, 6.47, -6.28)

# These points correspond to settled objects. The second approach to table
# 10 turns the base so the right gripper clears the neighbouring tea box.
GIFT_REGRASP = (([7.20, -2.85, 200], 0.74), 6.658, -3.040)
TEA_REGRASP = (FRONT, 6.648, -3.190)
LUNCH_TEA = (MIDDLE, 6.611, -6.429)
LUNCH_COCOA = (MIDDLE, 6.494, -6.315)
SEALED_GIFT = (MIDDLE, 6.633, -6.243)

JOBS = (
    ((GIFT_START, GIFT_FRONT), (TEA_START, TEA_FRONT)),
    ((GIFT_REGRASP, GIFT_SEAT), (TEA_REGRASP, TEA_SEAT)),
    ((COCOA_START, COCOA_SEAT),),
    ((LUNCH_TEA, (RETURN, -1.76, -1.32)),),
    ((LUNCH_COCOA, (RETURN, -1.60, -1.32)), (REFILL_START, TEA_SEAT)),
    ((TEA_SEAT, (([-1.32, -0.73, -90], 0.9), -1.44, -1.32)), (SEALED_GIFT, GIFT_FRONT)),
)



def log(action, payload):
    print(json.dumps({"action": action, **{k: v for k, v in payload.items() if k != "state"}}), flush=True)


def require(condition, action):
    if not condition:
        raise RuntimeError(action + " failed")


def move(env, action, xyz, *, frame="map", speed=0.12):
    response = env.move_eef(xyz, frame=frame, approach="top", side="right", speed=speed)
    log(action, response)
    # A 5 cm error on the empty return stroke still clears the box by 14 cm.
    clear = action == "retract" and response.get("off_m", 1.0) < 0.05
    require(response["ok"] or clear, action)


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


def transfer(env, pickup, placement):
    (source, top), x, y = pickup
    (destination, surface), tx, ty = placement
    z, tz = top + 0.029, surface + 0.037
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


def main():
    env = Env("http://world:8875")
    for i, job in enumerate(JOBS, 1):
        request_id = f"d1_{i:02d}"
        wait_for_request(env, request_id)
        log("begin", env.chore_begin(request_id))
        for pickup, placement in job:
            transfer(env, pickup, placement)
        if i == 2:
            env.tell("Manager", "The chocolates and tea are both in place at table 12.")
        require(any(c["id"] == request_id and c["status"] == "active"
                    for c in env.chores()), request_id)
        log("handoff", env.chore_done(request_id))

    for _ in range(12):
        if env.clock().get("day_over"):
            log("end of day", env.clock())
            return
        env.chores()
        env.wait()
    raise RuntimeError("Day did not finish")


if __name__ == "__main__":
    main()
