"""Reference for Library/nav, world seed 841, robot seed 1. Positions are in metres."""

import json
import math
import sys
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

sys.path.insert(0, "/opt/factory")
from client import Env

KIN = json.loads(Path("/home/robot/kinematics.json").read_text())
LINKS = KIN["chains"]["right"]
OFFSET = np.array(KIN["grasp_centre"]["right"]["pos"])
JOINTS = [link["joint"] for link in LINKS if link["joint"]]
NAMES = [joint["name"] for joint in JOINTS]
LIMITS = np.array([joint["range"] for joint in JOINTS]).T
FIXED = [(np.array(link["pos"]), Rotation.from_quat(np.roll(link["quat_wxyz"], -1)).as_matrix(),
          link["joint"]) for link in LINKS]


def go(env, position, keep_arms=False):
    result = env.go_to(position, keep_arms=keep_arms)
    print("navigate", position, result["pose"], flush=True)
    if not result["ok"]:
        raise RuntimeError(result["why"])


def fk(q):
    """Forward kinematics of the right grasp centre from the public robot model."""
    pos, basis = np.zeros(3), np.eye(3)
    values = iter(q)
    for shift, rotation, joint in FIXED:
        pos += basis @ shift
        basis = basis @ rotation
        if joint is not None:
            pivot = np.array(joint["pos"])
            pos += basis @ pivot
            basis = basis @ Rotation.from_rotvec(next(values) * np.array(joint["axis"])).as_matrix()
            pos -= basis @ pivot
    return pos + basis @ OFFSET, basis


def waypoint(env, state, target):
    # A top grasp with the jaw closing across the thin book, along the base Y axis.
    q = np.clip([state["joints"][name] for name in NAMES], *LIMITS)
    weights = np.array([0.023 if name.startswith("torso") else 0.005 for name in NAMES])

    def residual(angles):
        pos, basis = fk(angles)
        rotation = Rotation.from_matrix(basis).as_rotvec()
        return np.r_[pos - target, 0.22 * rotation, weights * (angles - q)]

    goal = least_squares(residual, q, bounds=LIMITS, max_nfev=75).x
    if np.linalg.norm(residual(goal)[:6]) > 0.014:
        raise RuntimeError(f"Unreachable grasp at {target}")
    speed = [0.6 if name.startswith("torso") else 1.5 for name in NAMES]
    ticks = math.ceil(20 * max(abs(goal - q) / speed)) + 12
    out = env.step(joints=dict(zip(NAMES, goal.tolist())), ticks=ticks)
    actual, _ = fk([out["joints"][name] for name in NAMES])
    if np.linalg.norm(actual - target) > 0.045:
        raise RuntimeError(f"Hand at {actual}, expected {target}")
    return out


def arm(env, xyz, spacing=0.10, frame="map"):
    target = np.array(xyz, dtype=float)
    if frame == "map":
        obs = [env.localize() for _ in range(12)]
        yaw = math.atan2(sum(math.sin(p["yaw"]) for p in obs), sum(math.cos(p["yaw"]) for p in obs))
        target[:2] -= np.mean([[p["x"], p["y"]] for p in obs], axis=0)
        target = Rotation.from_euler("z", -yaw).apply(target)
    state = env.step(ticks=1)
    start, basis = fk([state["joints"][name] for name in NAMES])
    count = max(1, math.ceil(np.linalg.norm(target - start) / spacing))
    if Rotation.from_matrix(basis).magnitude() > 0.5:
        count = 1
    for point in np.linspace(start, target, count + 1)[1:]:
        state = waypoint(env, state, point)


def jaw(env, opening):
    state = env.step(grippers={"right": {"open": opening, "force": 40}}, ticks=21)
    gap = state["grippers"]["right"]["open"]
    print("jaw", gap, flush=True)
    if opening == 0 and not 0.017 < gap < 0.070:
        raise RuntimeError("Lost the book")


def pick(env, x, y, z):
    arm(env, [x, y, z + 0.17])
    jaw(env, 0.095)
    arm(env, [x, y, z], spacing=0.048)
    jaw(env, 0)
    arm(env, [x, y, z + 0.18], spacing=0.048)
    jaw(env, 0)


def place(env, x, y, z):
    arm(env, [x, y, z + 0.18])
    arm(env, [x, y, z], spacing=0.048)
    jaw(env, 0.085)
    arm(env, [x, y, z + 0.18], spacing=0.048)


def drive(env, x, y):
    """Follow the clear east aisle at a reduced speed near readers, using wheel odometry."""
    obs = env.step(ticks=6)
    ox, oy, heading = obs["odometry"]
    samples = [env.localize() for _ in range(6)]
    x0 = sum(p["x"] for p in samples) / len(samples)
    y0 = sum(p["y"] for p in samples) / len(samples)
    yaw = math.atan2(sum(math.sin(p["yaw"]) for p in samples), sum(math.cos(p["yaw"]) for p in samples))
    delta = yaw - heading
    for _ in range(18):
        px, py, theta = obs["odometry"]
        dx = x - x0 - (px - ox) * math.cos(delta) + (py - oy) * math.sin(delta)
        dy = y - y0 - (px - ox) * math.sin(delta) - (py - oy) * math.cos(delta)
        dist = math.hypot(dx, dy)
        if dist < 0.050:
            env.step(ticks=6)
            return
        angle = theta + delta
        k = min(0.24 / dist, 1.25)
        forward = k * (math.cos(angle) * dx + math.sin(angle) * dy)
        lateral = k * (math.cos(angle) * dy - math.sin(angle) * dx)
        obs = env.step(base=[forward, lateral, 0], ticks=min(48, max(8, int(dist * 70))))
        if obs.get("bumped"):
            raise RuntimeError("Aisle obstructed")
    raise RuntimeError("Base did not reach waypoint")


def begin(env, request):
    for _ in range(12):
        if any(c["id"] == request and c["status"] == "pending" for c in env.chores()):
            env.chore_begin(request)
            return
        if env.clock().get("day_over"):
            break
        env.wait()
    raise RuntimeError(f"Missing request {request}")


def scan_and_stage(env, book_y, stand_y, spot):
    env.move_eef([0.42, -0.20, 1.16], speed=0.14)
    pick(env, 1.251, book_y, 0.967)
    place(env, 1.17, 1.042, 0.972)
    env.step(ticks=50)  # 2.5 seconds on the pad, in addition to the retraction.
    pick(env, 1.17, 1.042, 0.967)
    arm(env, [0.50, -0.16, 1.150], frame="robot")
    jaw(env, 0)
    env.step(base=[0, 0, -0.43], ticks=75)
    jaw(env, 0)
    # Carry the book lengthwise along the aisle, below 0.3 m/s near the reader.
    drive(env, 0.67, 0.31)
    drive(env, 0.897, -0.07)
    drive(env, 0.90, -2.40)
    go(env, [0.91, stand_y, 180], keep_arms=True)
    place(env, *spot)


def main():
    env = Env("http://world:8875")
    go(env, [0.645, 0.88, 0])
    begin(env, "d1_01")
    # Start with the outer (blue) volume. The white return stays on the counter.
    scan_and_stage(env, 0.781, -2.77, (0.36, -2.85, 0.842))
    go(env, [0.90, -2.43, 90])
    drive(env, 0.90, 0.0)
    drive(env, 0.64, 0.36)
    go(env, [0.645, 0.835, 0])
    scan_and_stage(env, 0.681, -3.13, (0.365, -3.035, 0.857))
    env.chore_done("d1_01")

    # Keep the wrist raised when moving beside the pair of standing books.
    for request, pickup, destination, drop in [
        ("d1_02", (0.343, -2.857), -4.51, (0.38, -4.49)),
        ("d1_03", (0.36, -3.042), -2.09, (0.36, -2.08)),
    ]:
        begin(env, request)
        go(env, [0.91, pickup[1] - 0.10, 180], keep_arms=True)
        pick(env, *pickup, 0.837)
        arm(env, [0.50, -0.16, 1.13], frame="robot")
        go(env, [0.91, destination - 0.10, 180], keep_arms=True)
        place(env, *drop, 0.842)
        env.chore_done(request)
    for _ in range(12):
        if env.clock().get("day_over"):
            return
        env.chores()
        env.wait()
    raise RuntimeError("Day did not finish")


if __name__ == "__main__":
    main()
