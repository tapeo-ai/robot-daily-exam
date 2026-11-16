"""Factory software of the Galaxea R1 Pro (numpy + scipy + opencv). It came with the robot; it knows nothing about
this venue beyond the installation files. Everything here can be read, changed and extended.

    from client import Env
    from r1bot import Robot
    env = Env(); bot = Robot(env)        # loads map.json and kinematics.json from this directory
    bot.go_to("counter")                 # drive to a named point of map.json (its `stand`), or go_to([x, y, yaw_deg])
    hit = bot.find("mug")                # look with the head camera -> {"xyz" (map), "robot_xyz", "top_z", ...}
    bot.pick("mug")                      # top-down grasp of what it sees in front of it
    bot.go_to("yuan_desk"); bot.place("yuan_desk")      # free spot on that surface, release, retreat
    bot.deliver("mug", "yuan_desk", frm="counter")      # the three steps above in one call
    bot.dock()
    c = bot.next_chore(); bot.serve_request(c, "mug", "counter", "yuan_desk")

    python r1bot.py go counter | look mug | pick mug | place yuan_desk | deliver mug counter yuan_desk | dock | chores

Factory defaults (module constants below; change them here or on the Robot, e.g. `bot.p["GRIP_FORCE"] = 60`):

| step   | default                                                                                              |
|--------|------------------------------------------------------------------------------------------------------|
| pick   | from above (APPROACH="top"), jaw open to width + 3 cm, grip force GRIP_FORCE = 40 N, lift at        |
|        | LIFT_SPEED = 0.25 m/s                                                                                |
| place  | on the free spot of the target surface nearest the robot (PLACE_SPOT="nearest"), lowered until the   |
|        | object is RELEASE_HEIGHT = 2 cm above the surface, jaw opened fast (OPEN_TIME = 0.3 s to full), then  |
|        | the hand retreats at once (RETREAT_WAIT = 0 s)                                                        |
| drive  | shortest path on map.json at DRIVE_SPEED = 0.6 m/s; stop when the base bumps, back off, replan        |
| chores | first come, first served (next_chore); chore_done when finished; it does not talk to people           |
| "put it back" | to where map.json says it belongs (the agent decides; nothing here moves things on its own)    |

What it does, honestly:
  - Kinematics from kinematics.json (URDF). Whole-body IK (torso_joint1-3 + 7 arm joints, damped least squares),
    torso postures kept under TORSO_TORQUE_MAX (URDF masses), fingers down ("top"), level forward ("front") or level
    towards a point. Reach fingers-down: ~0.9 m in front of the base, 0.65-1.3 m high. Things taller than
    SIDE_GRASP_H (if set) are held around the body from the side, come in level and go out backwards.
  - Hand moves (in, close, out; down, open, out) are straight lines planned first; the gravity sag of the hand is
    measured (FK of the measured joints) and corrected before going in. The arm avoids only what the head depth
    camera saw (ARM_MARGIN); the left arm and the torso are not checked.
  - Navigation: A* on map.json ('.' room to turn, '+' drivable facing along the way, '#' not; '+' only if needed).
    The base (0.60 m wide along its heading, 0.75 m across) faces along the path and turns only on '.' cells; a
    tight goal is entered sideways after turning nearby. A bump, a push felt in the torso (PUSH_TOL) or being stuck
    -> back off, avoid that spot, replan (BUMP_RETRIES); the map learns people and missed obstacles only so.
  - Perception: detector pixels densified with head depth -> centre of the top face; long things get a
    "minor_axis" (the jaw closes across it); at a named point the wrist camera looks if the head sees nothing.
    Free spots: depth points at the surface's height minus anything sticking up.
  - The grasp centre (kinematics.json) is the top of the finger pads, which reach FINGER_LEN = 4 cm beyond it.
    "Holding" = the jaw stopped more than HELD_MIN_OPEN open; nothing checks how the object sits.
  - Kin uses the module constants; Robot copies them into `bot.p`. Debugging: bot.nav_log, bot.scene, bot.holding.

Frames: map (x, y in metres, yaw from +x; localize() is the robot's pose in it, about 2 cm / 1 deg noisy),
robot (floor under the base centre, x forward, y left, z up). Points of map.json: `stand` = [x, y, yaw_deg].
"""
from __future__ import annotations

import base64
import heapq
import json
import math
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage, optimize, spatial

HERE = Path(__file__).resolve().parent

# ----------------------------------------------------------------------------------- factory parameters
GRIP_FORCE = 40.0          # N, gripper force limit while holding (1-140)
GRIP_OPEN = 0.10           # m, jaw opening at most (full); a grasp opens to the object's width + 2 x PICK_SPARE
PICK_SPARE = 0.015         # m, room on each side of the object when the jaw comes down around it
LIFT_SPEED = 0.25          # m/s, the hand going up with the object
LIFT_HEIGHT = 0.15         # m, how far it lifts before carrying
DESCEND_SPEED = 0.10       # m/s, the hand going down (to grasp and to place)
APPROACH = "top"           # "top" (fingers down) or "front" (level, into a shelf)
SIDE_GRASP_H = 0.0         # m, >0: things taller than this (< 9 cm across) are held around the body (off: bottles turn)
SIDE_GRASP_AT = 0.4        # ... at this fraction of their height (a bottle by its belly, not its neck)
BASE_TO_EDGE = 0.08        # m, the base stops this short of a counter's edge when it slides closer (no bump)
GRASP_DEPTH = 0.035        # m, grasp centre below the object's top (deeper: the palm meets the top at ~0.04)
PREGRASP_UP = 0.06         # m, finger tips above the object's top before descending
FINGER_LEN = 0.04          # m, finger pads below the grasp centre (URDF)
TIP_CLEAR = 0.006          # m, finger tips stay this far above the surface the object stands on
HELD_MIN_OPEN = 0.004      # m, jaw stopped wider than this = holding something
PLACE_SPOT = "nearest"     # "nearest" (to the robot), "drop" (map.json drop_xy, else nearest free to it)
PLACE_SEARCH_R = 0.35      # m, free spots are searched within this radius of the point's drop_xy
PLACE_MARGIN = 0.03        # m, free space kept around the object's footprint (and from the edge)
RELEASE_HEIGHT = 0.02      # m, object bottom above the surface when the jaw opens
OPEN_TIME = 0.3            # s, jaw from closed to fully open at release (the gripper cannot be faster than ~0.25)
RETREAT_WAIT = 0.0         # s, wait after opening before the hand leaves
RETREAT_UP = 0.10          # m, hand goes straight up after a release
DRIVE_SPEED = 0.6          # m/s, base speed on the way
TURN_SPEED = 0.6           # rad/s (a bump while turning fast can knock the torso over)
ACCEL = 1.0                # m/s^2, base acceleration limit
PUSH_TOL = 0.08            # rad, torso joints this far off their command while driving = touching something
GOAL_TOL = (0.03, 0.035)   # m, rad: arrived
NEAR_ENOUGH = 0.15         # m, blocked this close to the goal counts as arrived (with a note)
BUMP_RETRIES = 3           # replans after a bump
WALL_COST = 2.0            # path cost added near '#' cells (0: plain shortest path)
PLAN_MARGIN = 0.07         # m kept beyond the map's 0.31 m where possible ('.' cells; '+' only if there is no other way)
TURN_ROOM = 0.07           # m beyond the map's 0.31 m needed to turn on the spot (0.38 m: a '.' cell of map.json)
BACKOFF = 0.15             # m, back off after a bump
JOINT_SPEED = 0.8          # fraction of the joint speed limits (arm 1.5 rad/s, torso 0.6 rad/s) for arm moves
CARRY = (0.2, -0.05, 1.0)  # robot frame: hand while carrying, before the belly, within the base (z rises if needed)
IK_TOL = 0.01              # m, accepted IK position error
ELBOW_CLEAR = 0.04         # m, the wrist stays this far above the surface the hand works on
HEAD_LOOK_PITCH = (0.0, 0.9)  # rad, how far the torso may lean (torso_joint1) to look down
LOOK_TOL_DEG = 25.0        # deg, a looked-at point may be this far from the image centre (less bending)
TORSO_TORQUE_MAX = 450.0   # Nm, gravity torque allowed on torso_joint1-3 (motors: 600 Nm; beyond it the torso sags)
HELD_MASS = 1.0            # kg, assumed for what the hand holds (torso torque)
ARM_MARGIN = 0.055         # m, forearm/wrist axis keeps this far from what the head saw (Robot.arm_clear)

DRIVE_POSE = {"torso_joint1": 0.0, "torso_joint2": 0.0, "torso_joint3": 0.0, "torso_joint4": 0.0,
              **{f"right_arm_joint{i}": 0.0 for i in range(1, 8)}, **{f"left_arm_joint{i}": 0.0 for i in range(1, 8)},
              "right_arm_joint1": 0.6, "right_arm_joint4": -1.5, "left_arm_joint1": 0.6, "left_arm_joint4": -1.5}  # tucked
DOCK_POSE = {**DRIVE_POSE, "right_arm_joint1": 0.0, "right_arm_joint2": -0.25, "right_arm_joint4": -1.6,
             "left_arm_joint1": 0.0, "left_arm_joint2": 0.25, "left_arm_joint4": -1.6}
TORSO = [f"torso_joint{i}" for i in range(1, 5)]
ARM = {s: [f"{s}_arm_joint{i}" for i in range(1, 8)] for s in ("left", "right")}
IK_JOINTS = {s: TORSO[:3] + ARM[s] for s in ARM}        # whole body: torso pitch joints + the arm
SPEED = {"torso": 0.6, "arm": 1.5}                       # rad/s (the robot's limits)
DT = 0.05
# arm seeds for IK besides the current arm: reaching forward, sideways, low
IK_STARTS = {"right": [{"right_arm_joint2": -0.3, "right_arm_joint4": -1.5}, {"right_arm_joint1": -1.0, "right_arm_joint4": -1.8},
                       {"right_arm_joint1": -0.5, "right_arm_joint2": -0.6, "right_arm_joint4": -1.2}],
             "left": [{"left_arm_joint2": 0.3, "left_arm_joint4": -1.5}, {"left_arm_joint1": -1.0, "left_arm_joint4": -1.8},
                      {"left_arm_joint1": -0.5, "left_arm_joint2": 0.6, "left_arm_joint4": -1.2}]}
# link masses (kg) and centres of mass in the link frame, from the URDF: the torso's gravity torque
LINK_MASS = {"torso_link1": (5.72, (0.001, 0.003, 0.231)), "torso_link2": (3.5, (0.005, 0.014, 0.157)),
             "torso_link3": (3.4, (0.0, -0.006, 0.02)), "torso_link4": (5.0, (0.005, 0.0, 0.212)),
             "zed_link": (2.05, (0.06, 0.016, -0.068))}
for _s, _m in (("right", 1), ("left", -1)):
    LINK_MASS.update({f"{_s}_arm_base_link": (1.48, (0, -0.035 * _m, 0)), f"{_s}_arm_link1": (1.135, (0, -0.074 * _m, 0)),
                      f"{_s}_arm_link2": (0.92, (-0.025, 0.0, -0.033)), f"{_s}_arm_link3": (1.245, (0.005, 0.0, -0.113)),
                      f"{_s}_arm_link4": (0.83, (0.0, -0.036, -0.05)), f"{_s}_arm_link5": (0.8, (0, 0, -0.07)),
                      f"{_s}_arm_link6": (0.527, (0.002, -0.027 * _m, 0)), f"{_s}_arm_link7": (0.185, (-0.023, 0, -0.057)),
                      f"{_s}_gripper_link": (0.47, (0.02, -0.007, 0.023))})


# ----------------------------------------------------------------------------------- small math
def quat_to_mat(q):
    w, x, y, z = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def want_axis(approach):
    """The fingers' direction: "top" = down, "front" = robot +x, or a vector (robot frame)."""
    if isinstance(approach, str):
        return np.array([0, 0, -1.0]) if approach == "top" else np.array([1.0, 0, 0])
    return np.asarray(approach, float) / np.linalg.norm(approach)


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def to_map(pose, p):
    """Robot-frame point(s) -> map frame, pose = (x, y, yaw rad)."""
    c, s, p = math.cos(pose[2]), math.sin(pose[2]), np.array(p, float)
    p[..., 0], p[..., 1] = pose[0] + c * p[..., 0] - s * p[..., 1], pose[1] + s * p[..., 0] + c * p[..., 1]
    return p


def to_robot(pose, p):
    """Map-frame point(s) -> robot frame."""
    c, s, p = math.cos(pose[2]), math.sin(pose[2]), np.array(p, float)
    dx, dy = p[..., 0] - pose[0], p[..., 1] - pose[1]
    p[..., 0], p[..., 1] = c * dx + s * dy, -s * dx + c * dy
    return p


# ----------------------------------------------------------------------------------- kinematics (kinematics.json)
class Kin:
    """Forward and inverse kinematics in the robot frame (base_link at height base_z under no rotation)."""

    def __init__(self, path=HERE / "kinematics.json"):
        K = json.loads(Path(path).read_text())
        self.K, self.base_z = K, float(K["base_z"])
        self.chains = {}                  # per link: offset, rotation, name, (joint name, axis, point, K, K @ K)
        for name, links in K["chains"].items():
            ch = []
            for L in links:
                j = L["joint"]
                if j and j["type"] != "hinge":
                    raise ValueError(f"r1bot handles hinge joints only ({j['name']})")
                jj = None
                if j:
                    a = np.asarray(j["axis"], float) / np.linalg.norm(j["axis"])
                    Kx = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
                    jj = (j["name"], a, np.asarray(j["pos"], float), Kx, Kx @ Kx)
                ch.append((np.array(L["pos"], float), quat_to_mat(L["quat_wxyz"]), L["link"], jj))
            self.chains[name] = ch
        self.range = {L["joint"]["name"]: tuple(L["joint"]["range"]) for ch in K["chains"].values() for L in ch if L["joint"]}
        self.grasp_off = {s: np.array(g["pos"]) for s, g in K["grasp_centre"].items()}
        self.approach_ax = {s: np.array(g["approach_axis"]) for s, g in K["grasp_centre"].items()}
        self.cam = {c: (np.array(v["pos"]), quat_to_mat(v["quat_wxyz"])) for c, v in K["cameras"].items()}
        self._torsos = None

    def frames(self, chain: str, q: dict):
        """-> end (p, R); for every joint on the way (name, world axis, world point on the axis); every link
        (name, origin, rotation). Robot frame."""
        R, p = np.eye(3), np.array([0.0, 0.0, self.base_z])
        joints, links = [], []
        for pos, Rl, link, j in self.chains[chain]:
            p = p + R @ pos
            R = R @ Rl
            if j:
                name, a, jp, Kx, K2 = j
                t = q.get(name, 0.0)
                Rj = np.eye(3) + math.sin(t) * Kx + (1 - math.cos(t)) * K2
                joints.append((name, R @ a, p + R @ jp))
                p = p + R @ (jp - Rj @ jp)
                R = R @ Rj
            links.append((link, p, R))
        return p, R, joints, links

    def grasp(self, side: str, q: dict):
        """Grasp centre, approach axis (fingers' direction) and closing axis (gripper y) in the robot frame."""
        p, R, _, _ = self.frames(side, q)
        return p + R @ self.grasp_off[side], R @ self.approach_ax[side], R[:, 1]

    def camera(self, cam: str, q: dict):
        """Camera position and orientation (OpenGL: looks along -z, +y up) in the robot frame."""
        p, R, _, _ = self.frames(cam, q)
        cp, cR = self.cam[cam]
        return p + R @ cp, R @ cR

    def torso_torque(self, q: dict, held=0.0, side="right"):
        """Gravity torque (Nm) on torso_joint1-3 in posture q, with `held` kg in the hand of `side`."""
        mass = []
        seen = set()
        for ch in ("head", "right", "left"):
            for ln, p, R in self.frames(ch, q)[3]:
                if ln in LINK_MASS and ln not in seen:
                    seen.add(ln)
                    m, c = LINK_MASS[ln]
                    mass.append((m * 1.07, p + R @ np.asarray(c)))      # +7 %: cameras, cables, fingers
        if held:
            mass.append((held, self.grasp(side, q)[0]))
        out = {}
        for name, a, o in self.frames("head", q)[2][:3]:
            out[name] = float(a @ sum(np.cross(c - o, [0, 0, -9.81 * m]) for m, c in mass))
        return out

    def balanced_torsos(self, limit=350.0):
        """Torso postures (torso_joint1-3 on a 0.2 rad grid) whose gravity torque stays under `limit` with the arms
        folded: the robot leans, bends and squats only like this (cached)."""
        if self._torsos is None:
            out = []
            for t1 in np.arange(0.0, 1.41, 0.2):
                for t2 in np.arange(-2.2, 0.31, 0.2):
                    for t3 in np.arange(-0.4, 1.21, 0.2):
                        q = {**DRIVE_POSE, "torso_joint1": t1, "torso_joint2": t2, "torso_joint3": t3}
                        if max(abs(v) for v in self.torso_torque(q).values()) < limit:
                            out.append((round(float(t1), 2), round(float(t2), 2), round(float(t3), 2)))
            self._torsos = out
        return self._torsos

    def _solve(self, q, target, want, cd, side, joints, iters):
        """Damped least squares on `joints` from q (modified in place)."""
        lo = np.array([self.range[j][0] for j in joints])
        hi = np.array([self.range[j][1] for j in joints])
        for _ in range(iters):
            p, R, js, _ = self.frames(side, q)
            c = p + R @ self.grasp_off[side]
            ax = R @ self.approach_ax[side]
            ep = target - c
            er = np.cross(ax, want)
            if ep @ ep < 4e-8 and er @ er < 4e-6:
                break
            jd = {n: (a, o) for n, a, o in js}
            A = np.array([jd[n][0] for n in joints])
            O = np.array([jd[n][1] for n in joints])
            rows, e = [np.cross(A, c - O).T, 0.3 * A.T], [ep, 0.3 * er]
            if cd is not None:
                gy = R[:, 1] * (1 if R[:, 1] @ cd >= 0 else -1)
                rows.append(0.3 * A.T)
                e.append(0.3 * np.cross(gy, cd))
            J, e = np.vstack(rows), np.concatenate(e)
            dq = J.T @ np.linalg.solve(J @ J.T + 1e-3 * np.eye(J.shape[0]), e)
            x = np.clip(np.array([q[n] for n in joints]) + 0.5 * dq, lo, hi)
            q.update(zip(joints, x.tolist()))
        return q

    def ik(self, target, side="right", approach="top", q_now: dict | None = None, close_dir=None,
           joints=None, min_z=None, held=0.0, n_torso=8, n_seeds=1, iters=100, accept=None):
        """Grasp centre at `target` (robot frame), fingers down ("top") or level along +x ("front"); optional
        close_dir: horizontal direction the jaw should close along. joints: the arm only (torso kept), or by
        default the whole body: the torso takes one of the balanced postures whose shoulder is about an arm's
        length from the target, the arm is solved for each, and the solution nearest q_now that reaches
        (IK_TOL), keeps the wrist above min_z, keeps the torso torque under TORSO_TORQUE_MAX, stays clear of
        the joint limits and passes `accept(q)` (if given) wins.
        -> (q dict with all joints, position error m, angle error rad)."""
        q_now = dict(DRIVE_POSE if q_now is None else q_now)
        joints = joints or IK_JOINTS[side]
        want = want_axis(approach)
        cd = None if close_dir is None else np.asarray(close_dir, float) / np.linalg.norm(close_dir)
        target = np.asarray(target, float)
        arm = ARM[side]
        torsos = [tuple(q_now[j] for j in TORSO[:3])]
        if any(j in joints for j in TORSO[:3]):
            scored = []
            for t in self.balanced_torsos():
                qq = {**q_now, **dict(zip(TORSO[:3], t))}
                sh = self.frames(side, qq)[3][5][1]              # the arm's shoulder (arm_link1)
                d = np.linalg.norm(target - sh)
                move = sum((a - b) ** 2 for a, b in zip(t, torsos[0]))
                scored.append((abs(d - 0.42) + 2.0 * move, t))      # bend little: a leaning torso shakes the hand
            torsos += [t for _, t in sorted(scored)[:n_torso]]
        seeds = [{j: q_now[j] for j in arm}] + [{j: st.get(j, 0.0) for j in arm} for st in IK_STARTS[side][:n_seeds]]
        sols = []
        for t in torsos:
            for sd in seeds:
                q = self._solve({**q_now, **dict(zip(TORSO[:3], t)), **sd}, target, want, cd, side, arm, iters)
                c, ax, gy = self.grasp(side, q)
                perr = float(np.linalg.norm(target - c))
                aerr = float(math.acos(np.clip(ax @ want, -1, 1)))
                if cd is not None:
                    aerr = max(aerr, float(math.acos(np.clip(abs(gy @ cd), -1, 1))))
                bad = 0.0
                if min_z is not None:            # wrist below the working surface: a collision
                    links = self.frames(side, q)[3]
                    bad = max([min_z - lp[2] for ln, lp, _ in links if ln[-5:] in ("link5", "link6")] + [0.0])
                tq = max(abs(v) for v in self.torso_torque(q, held, side).values())
                bad += max(0.0, tq - TORSO_TORQUE_MAX) / 100.0       # the torso could not hold it
                dist = sum((q[j] - q_now[j]) ** 2 * (4.0 if j.startswith("torso") else 1.0) for j in joints)
                dist += sum(max(0.0, 0.15 - min(q[j] - self.range[j][0], self.range[j][1] - q[j])) * 20 for j in arm)
                sols.append((perr, aerr, bad, dist, q))
        good = sorted([s for s in sols if s[0] < IK_TOL and s[1] < 0.15 and s[2] <= 0.0], key=lambda s: s[3])
        for s in good:
            if accept is None or accept(s[4]):
                return s[4], s[0], s[1]
        best = min(sols, key=lambda s: s[0] + 0.05 * s[1] + 2 * s[2] + (1.0 if good else 0.0))
        return best[4], (max(best[0], 0.05) if good else best[0]), best[1]

    def line(self, q, p_to, side="right", approach="top", close_dir=None, step=0.0125, held=0.0):
        """Joint postures moving the grasp centre from where it is in q straight to p_to, one per `step` m: the
        arm alone if it can, else arm + torso (keeping the torso torque under TORSO_TORQUE_MAX). None if the
        body cannot follow the line (error > 5 mm or a jump > 0.12 rad between steps)."""
        want = want_axis(approach)
        cd = None if close_dir is None else np.asarray(close_dir, float) / np.linalg.norm(close_dir)
        p0 = self.grasp(side, q)[0]
        n = max(1, int(math.ceil(np.linalg.norm(np.asarray(p_to) - p0) / step)))
        for joints in (ARM[side], IK_JOINTS[side]):
            out, qq = [], q
            for k in range(1, n + 1):
                p = p0 + (np.asarray(p_to) - p0) * k / n
                q2 = self._solve(dict(qq), p, want, cd, side, joints, 60)
                if np.linalg.norm(self.grasp(side, q2)[0] - p) > 0.005 or \
                        max(abs(q2[j] - qq[j]) for j in joints) > 0.12 or \
                        (joints is not ARM[side] and
                         max(abs(v) for v in self.torso_torque(q2, held, side).values()) > TORSO_TORQUE_MAX):
                    out = None
                    break
                out.append(q2)
                qq = q2
            if out:
                return out
        return None


# ----------------------------------------------------------------------------------- the installation map (map.json)
class GridMap:
    """map.json: the drivable grid, the named points (surfaces) and areas, and what this robot bumped into."""

    def __init__(self, path=HERE / "map.json"):
        M = json.loads(Path(path).read_text())
        self.M, self.res = M, float(M["resolution_m"])
        self.x0, self.y0 = M["origin_xy"]
        self.free = np.array([[ch in ".+" for ch in row] for row in M["grid_rows"]])     # the centre may be here
        self.turn = np.array([[ch == "." for ch in row] for row in M["grid_rows"]])      # ...and turn in place
        self.bumped = np.zeros_like(self.free)          # cells this robot bumped into (avoided, not forbidden)
        # m of space beyond the 0.31 m a '+' cell has: 0 on '+', from 0.07 (0.38 m) up on '.' cells
        self.clear = np.where(self.turn, 0.07 + ndimage.distance_transform_edt(self.turn) * self.res - self.res, 0.0)
        self.cost = 1.0 + WALL_COST * np.clip(0.3 - self.clear, 0, 0.3) / 0.3  # keep off the walls where there is room
        self.points, self.areas, self.dock = M["points"], M.get("areas", {}), M["dock"]

    def cell(self, xy):
        return int(round((xy[1] - self.y0) / self.res)), int(round((xy[0] - self.x0) / self.res))

    def xy(self, c):
        return np.array([self.x0 + c[1] * self.res, self.y0 + c[0] * self.res])

    def inside(self, c):
        return 0 <= c[0] < self.free.shape[0] and 0 <= c[1] < self.free.shape[1]

    def room(self, xy):
        """m of space beyond the robot's 0.31 m at a map point (0 on and off '#' cells)."""
        c = self.cell(xy)
        return float(self.clear[c]) if self.inside(c) and self.free[c] else 0.0

    def mark_bump(self, xy, r=0.3):
        ii, jj = np.indices(self.bumped.shape)
        i, j = self.cell(xy)
        self.bumped |= np.hypot(ii - i, jj - j) * self.res <= r

    def blocked(self, ends=(), r_open=0.45, margin=0.0, hard_bumps=False):
        """Cells the robot's centre may not use: '#', cells closer than `margin` to a '#', bumped cells. The start
        and the goal (often a stand by furniture) get a free disc of r_open around them."""
        B = ~self.free | (self.clear < margin) | (self.bumped if hard_bumps else False)
        k = int(math.ceil(r_open / self.res))
        ii, jj = np.ogrid[-k:k + 1, -k:k + 1]
        disc = ii ** 2 + jj ** 2 <= k * k
        for e in ends:
            i, j = self.cell(e)
            sl = (slice(max(0, i - k), i + k + 1), slice(max(0, j - k), j + k + 1))
            sub = disc[k - (i - sl[0].start):k + (sl[0].stop - i), k - (j - sl[1].start):k + (sl[1].stop - j)]
            B[sl] &= ~sub
        return B

    def plan(self, a, b, margin=None):
        """A* from a to b (map xy) keeping PLAN_MARGIN beyond the map's 0.31 m where it can (else none);
        corner waypoints after a, b last. None if no way."""
        s, g = self.cell(a), self.cell(b)
        if not (self.inside(s) and self.inside(g)):
            return None
        tries = [(PLAN_MARGIN, True), (0.0, True), (0.0, False)] if margin is None else [(margin, True), (margin, False)]
        for m, hard in tries:                             # bumped spots: forbidden if possible, else avoided
            B = self.blocked((a, b), margin=m, hard_bumps=hard)
            path = astar(B, s, g, self.cost + 20.0 * self.bumped)
            if path is not None:
                break
        if path is None:
            return None
        pts = [self.xy(c) for c in path]
        S = self.blocked((a, b), r_open=0.2, margin=0.12, hard_bumps=True)   # shortcuts only where there is room
        out, i = [], 0                                      # and narrow halls the path keeps to the middle
        while i < len(pts) - 1:
            j = len(pts) - 1
            while j > i + 1 and not self.line_free(pts[i], pts[j], S):
                j -= 1
            out.append(pts[j])
            i = j
        return (out or [None])[:-1] + [np.asarray(b[:2], float)]

    def line_free(self, a, b, B):
        n = int(np.linalg.norm(b - a) / (self.res * 0.5)) + 1
        return all(not B[self.cell(a + (b - a) * t)] for t in np.linspace(0, 1, n))


def astar(B, s, g, cost_map=None):
    if B[s] or B[g]:
        return None
    openq, came, cost = [(0.0, s)], {s: None}, {s: 0.0}
    steps = [(1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)]
    while openq:
        _, c = heapq.heappop(openq)
        if c == g:
            out = []
            while c is not None:
                out.append(c)
                c = came[c]
            return out[::-1]
        for di, dj, w in steps:
            n = (c[0] + di, c[1] + dj)
            if not (0 <= n[0] < B.shape[0] and 0 <= n[1] < B.shape[1]) or B[n]:
                continue
            nc = cost[c] + w * (1.0 if cost_map is None else cost_map[n])
            if nc < cost.get(n, 1e18):
                cost[n], came[n] = nc, c
                heapq.heappush(openq, (nc + math.hypot(n[0] - g[0], n[1] - g[1]), n))
    return None


# ----------------------------------------------------------------------------------- the robot
class Robot:
    def __init__(self, env, kin_path=HERE / "kinematics.json", map_path=HERE / "map.json", verbose=True):
        self.env, self.kin, self.map = env, Kin(kin_path), GridMap(map_path)
        self.p = {k: v for k, v in globals().items() if k.isupper() and isinstance(v, (int, float, str, tuple))}
        info = env.info()
        self.cams = info["cameras"]
        self.holding = None            # {"word", "below": grasp centre above the object's bottom, "radius", "side"}
        self.verbose = verbose
        self.last = None
        self._torso_cmd = {j: 0.0 for j in TORSO}
        self.jaw = GRIP_OPEN           # how far the jaw is open for the move being planned
        self.scene = None              # head depth points the arm checks against (robot frame; until the base moves)
        self.nav_log = []              # the last drive: legs, then (time, pose, waypoint, wanted yaw, may turn, torso)

    def log(self, *a): print("[r1bot]", *a, flush=True) if self.verbose else None
    # ------------------------------------------------------------------ state
    def state(self): return self.env_step(ticks=1)     # one tick: the current joints, grippers, odometry

    def q(self, st=None): return dict((st or self.last or self.state())["joints"])

    def pose(self, n=5):
        """Robot pose in the map (x, y, yaw rad): the mean of n localize() readings (each ~2 cm / 1 deg noisy)."""
        r = [self.env.localize() for _ in range(n)]
        yaw = math.atan2(sum(math.sin(p["yaw"]) for p in r), sum(math.cos(p["yaw"]) for p in r))
        return np.array([np.mean([p["x"] for p in r]), np.mean([p["y"] for p in r]), yaw])

    def point(self, name): return self.map.points[name]        # map.json point: name, drop_xy, height_m, stand, approach

    # ------------------------------------------------------------------ joints and gripper
    def move_joints(self, target: dict, speed=None, grip=None, settle=True):
        """All joints to `target` together (straight line in joint space, at `speed` x the joint limits)."""
        speed = speed or self.p["JOINT_SPEED"]
        q0 = self.q()
        tgt = {**q0, **target}
        self._torso_cmd = {j: tgt[j] for j in TORSO}
        T = max(abs(tgt[j] - q0[j]) / (SPEED["torso" if j.startswith("torso") else "arm"] * speed) for j in tgt)
        n = max(1, int(math.ceil(T / (2 * DT))))
        for k in range(1, n + 1):
            a = k / n
            self.last = self.env.step(joints={j: q0[j] + a * (tgt[j] - q0[j]) for j in tgt}, grippers=grip, ticks=2)
            grip = None
            if self.last.get("period_ended"):
                break
        if settle:
            for _ in range(10):
                err = max(abs(self.last["joints"][j] - tgt[j]) for j in tgt)
                if err < 0.01:
                    break
                self.last = self.env.step(ticks=2)
        return self.last

    def gripper(self, open_m, force=None, side="right", seconds=0.4):   # -> the gripper's state after `seconds`
        g = {"open": float(open_m), "force": float(force or self.p["GRIP_FORCE"])}
        return self.env_step(grippers={side: g}, ticks=max(1, int(round(seconds / DT))))["grippers"][side]

    def env_step(self, **kw): self.last = self.env.step(**kw); return self.last   # env.step, remembering the state

    def hand(self, side="right", q=None): return self.kin.grasp(side, q or self.q())[0]   # grasp centre now

    def move_hand(self, xyz=None, side="right", approach=None, speed=None, close_dir=None, plan=None):
        """Grasp centre straight to xyz (robot frame) at `speed` m/s, or along a Kin.line `plan`. -> {"ok", "why"}"""
        approach = approach or self.p["APPROACH"]
        speed = speed or self.p["DESCEND_SPEED"]
        plan = plan or self.kin.line(self.q(), xyz, side, approach, close_dir)
        if not plan:
            return {"ok": False, "why": f"the arm cannot move straight to {np.round(xyz, 3).tolist()}"}
        p_prev = self.hand(side)
        for q in plan:
            p = self.kin.grasp(side, q)[0]
            ticks = max(1, int(round(np.linalg.norm(p - p_prev) / speed / DT)))
            p_prev = p
            self.last = self.env.step(joints={j: q[j] for j in IK_JOINTS[side]}, ticks=ticks)
        self._torso_cmd.update({j: q[j] for j in TORSO[:3]})
        for _ in range(20):                              # let the joints catch up
            if max(abs(self.last["joints"][j] - q[j]) for j in IK_JOINTS[side]) < 0.01:
                break
            self.last = self.env.step(ticks=2)
        return {"ok": True}

    def reach_over(self, q_goal, side="right", up=0.12, held=0.0):
        """Joint move to q_goal through a point higher and nearer the body (not sweeping over the surface); picking,
        when a seen top on the way stands near the goal's height (a jug before the lunchbox), first above the goal."""
        g, h = self.kin.grasp(side, q_goal)[0], self.hand(side)
        via = np.array([0.5 * (g[0] + max(h[0], 0.2)), 0.5 * (g[1] + h[1]), max(g[2], h[2]) + up])
        qv, err, _ = self.kin.ik(via, side, "top", self.q(), held=held)
        if err < 0.03:
            self.move_joints(qv)
        if self.scene is not None and not self.holding:
            P = self.scene[0]
            d = np.min([np.linalg.norm(P[:, :2] - h[:2] - (g[:2] - h[:2]) * t, axis=1) for t in np.linspace(0, 1, 8)], 0)
            P = P[(d < 0.15) & (np.linalg.norm(P[:, :2] - g[:2], axis=1) > 0.06) & (P[:, 2] < g[2] + 0.25), 2]
            if len(P) > 3 and (top := float(np.sort(P)[-3])) > g[2] - 0.05:     # in the goal's posture, no wrist flip
                qv, err, _ = self.kin.ik(np.array([g[0], g[1], max(via[2], top + 0.08)]), side, "top", q_goal, held=held)
                if err < 0.03 and max(abs(qv[j] - q_goal[j]) for j in ARM[side]) < 0.6:
                    self.move_joints(qv)
        return self.move_joints(q_goal)

    def withdraw(self, side="right", keep_xy=None, keep_r=0.1, margin=0.05):
        """Up until what it holds clears the tallest thing the head saw on the way back, then back to the body."""
        h = self.hand(side)
        below = self.holding["below"] if self.holding else 0.0
        top = 0.0
        if self.scene is not None:
            P = self.scene[0]                            # around the hand and along its way back
            b2 = np.array([min(h[0], 0.35), 0.5 * (h[1] + self.p["CARRY"][1])])
            near = np.min([np.linalg.norm(P[:, :2] - (h[:2] + (b2 - h[:2]) * t), axis=1)
                           for t in np.linspace(0, 1, 6)], axis=0) < 0.15
            if keep_xy is not None:
                near &= np.linalg.norm(P[:, :2] - np.asarray(keep_xy)[:2], axis=1) > keep_r
            if near.sum() > 3:
                top = float(np.sort(P[near, 2])[-3])     # thin tall things (a bottle) have few points
        z = max(h[2], top + below + margin)
        held = self.p["HELD_MASS"] if self.holding else 0.0
        if z > h[2] + 0.005:
            plan = self.kin.line(self.q(), [h[0], h[1], z], side, self.hand_axis(), held=held)
            if plan:
                self.move_hand(None, side, speed=self.p["LIFT_SPEED"], plan=plan)
        back = [min(h[0], 0.35), 0.5 * (h[1] + self.p["CARRY"][1]), max(z, self.hand(side)[2])]
        q, err, _ = self.kin.ik(back, side, self.hand_axis(), self.q(), held=held)   # one slow joint move, high
        self.move_joints(q, speed=0.3) if err < 0.02 else None
        return back[2]                                   # the hand height that clears what stands around

    def hand_axis(self, side="right"): return "top" if (ax := self.kin.grasp(side, self.q())[1])[2] < -0.7 else ax   # fingers now

    def servo_hand(self, q_cmd, side="right", approach="top", close_dir=None, tol=0.003):
        """Measure the hand's gravity sag (FK of measured joints), re-aim up to 3x. -> (command, target offset)."""
        target = self.kin.grasp(side, q_cmd)[0]
        off = np.zeros(3)
        for _ in range(3):
            e = target - self.hand(side, self.q(self.state()))
            if np.linalg.norm(e) < tol:
                break
            off = off + e
            q_cmd, err, _ = self.kin.ik(target + off, side, approach, q_cmd, close_dir, joints=ARM[side])
            self.move_joints(q_cmd, settle=False)
            self.last = self.env.step(ticks=6)
        return q_cmd, off

    def drive_pose(self): return self.move_joints(DRIVE_POSE)   # torso upright, upper arms back, forearms down

    def carry_pose(self, z=None, side="right"):
        """Hand in front of the belly (CARRY), fingers down, the object level; z rises for tall targets."""
        x, y, z0 = self.p["CARRY"]
        tgt = np.array([x, y if side == "right" else -y, max(z0, z or 0.0)])
        q0 = {**self.q(), **{j: 0.0 for j in TORSO}}                     # torso upright, the arm alone
        other = "left" if side == "right" else "right"
        q0.update({j: DRIVE_POSE[j] for j in ARM[other]})
        ap = "front" if (self.holding or {}).get("side_grasp") else "top"
        q, err, _ = self.kin.ik(tgt, side, ap, q0, joints=ARM[side])
        if err > 0.02:
            q, err, _ = self.kin.ik(tgt, side, ap, q0, held=self.p["HELD_MASS"])
        return self.move_joints(q, speed=0.3)              # gently: what it holds can swing out

    # ------------------------------------------------------------------ base
    def drive(self, vx, vy, wz, seconds):
        """Raw base velocity (robot frame) for `seconds`; -> the step's state (bump: what it touched)."""
        self.scene = None
        return self.env_step(base=[vx, vy, wz], ticks=max(1, int(round(seconds / DT))))

    def go_to(self, where, yaw=None):
        """Drive to a named point (its stand), an area name, or [x, y] / [x, y, yaw_deg] in the map frame."""
        if isinstance(where, str):
            if where in self.map.points:
                where = self.map.points[where]["stand"]
            elif where in self.map.areas:
                where = self.map.areas[where]
            else:
                raise KeyError(f"unknown place {where}")
        x, y = float(where[0]), float(where[1])
        yaw = math.radians(where[2]) if len(where) > 2 else yaw
        self.nav_log = []
        self.scene = None
        q = self.q()
        if not self.holding and max(abs(q[j] - DRIVE_POSE[j]) for j in DRIVE_POSE) > 0.05:
            self.drive_pose()                            # arms tucked before driving
        for attempt in range(self.p["BUMP_RETRIES"] + 1):
            pose = self.pose(3)
            path = self.map.plan(pose[:2], (x, y))
            if path is None:
                return {"ok": False, "why": "no path on the map", "pose": pose.round(3).tolist()}
            legs = [(path, yaw, None)]
            if yaw is not None and self.map.room((x, y)) < self.p["TURN_ROOM"]:
                legs = self._turn_spot(pose, (x, y), yaw) or legs
            for leg, lyaw, tol in legs:
                r = self._follow(leg, lyaw, tol=tol)
                if not r["ok"]:
                    break
            sag = self.torso_sag()
            if sag:
                return {**r, "ok": False, "why": f"torso sagged ({sag}); the robot cannot straighten itself"}
            if r["ok"] or r["why"] not in ("bump", "stuck"):
                return r
            self.log(f"{r['why']} ({r.get('what', 'blocked without a bump')}), backing off and replanning ({attempt + 1}/{self.p['BUMP_RETRIES']})")
            v = r["v_map"]
            hit = r["pose"][:2] + 0.38 * v / (np.linalg.norm(v) + 1e-9)
            self.map.mark_bump(hit)
            back = to_robot((0, 0, r["pose"][2]), np.array([-v[0], -v[1], 0]))
            n = np.linalg.norm(back[:2]) + 1e-9
            self.drive(0.2 * back[0] / n, 0.2 * back[1] / n, 0, self.p["BACKOFF"] / 0.2)
        return {"ok": False, "why": "bumped too often", "pose": self.pose().round(3).tolist()}

    def torso_sag(self, tol=0.15):                     # '' or the torso joints off their command (it gave way)
        st = self.last or self.state()
        return ", ".join(f"{j} {st['joints'][j]:.2f}" for j in TORSO[:3]
                         if abs(st["joints"][j] - self._torso_cmd.get(j, 0.0)) > tol)

    def _turn_spot(self, pose, goal, yaw):
        """The goal is too tight to turn on: the nearest spot within 1.2 m of it with room to turn and a straight
        free line to it. Drive there, turn to the final yaw, then slide straight in without turning.
        -> list of (waypoints, yaw) legs, or None."""
        M = self.map
        B = M.blocked((goal,), r_open=0.25)
        gi, gj = M.cell(goal)
        k = int(1.2 / M.res)
        best = None
        for i in range(max(0, gi - k), min(M.free.shape[0], gi + k + 1)):
            for j in range(max(0, gj - k), min(M.free.shape[1], gj + k + 1)):
                c = M.xy((i, j))
                d = float(np.linalg.norm(c - goal))
                if d > 1.2 or not M.free[i, j] or M.clear[i, j] < self.p["TURN_ROOM"] + 0.03:
                    continue
                if best is None or d < best[0]:
                    if M.line_free(c, np.asarray(goal, float), B):
                        best = (d, c)
        if best is None:
            return None
        path = M.plan(pose[:2], best[1])
        if path is None:
            return None
        self.log(f"turning spot {np.round(best[1], 2).tolist()} (the goal is tight)")
        return [(path, yaw, (0.08, 0.05)), ([np.asarray(goal, float)], yaw, None)]

    def _follow(self, path, yaw, max_s=240, tol=None):
        """Follow corner waypoints with localize() feedback, facing along the path, the final yaw at the goal. The
        swerve base moves sideways as well, so it only turns where there is room (TURN_ROOM beyond the map's
        0.31 m) and otherwise keeps its heading; at a tight goal it turns slowly, and gives up when stuck."""
        speed, wmax = self.p["DRIVE_SPEED"], self.p["TURN_SPEED"]
        tol_d, tol_a = tol or self.p["GOAL_TOL"]
        goal, k, v_prev = np.asarray(path[-1], float), 0, np.zeros(2)
        self.nav_log.append(("path", np.round(path, 2).tolist(), "yaw", yaw))
        hist = []
        for step in range(int(max_s / (3 * DT))):
            pose = np.array([*map(float, (lambda p: (p["x"], p["y"], p["yaw"]))(self.env.localize()))])
            if np.linalg.norm(goal - pose[:2]) < 0.2:      # close: average out the localisation noise
                pose = self.pose(4)
            while k < len(path) - 1 and np.linalg.norm(path[k] - pose[:2]) < 0.25:
                k += 1
            d_goal = float(np.linalg.norm(goal - pose[:2]))
            vec = path[k] - pose[:2]
            dist = float(np.linalg.norm(vec))
            near = d_goal < 0.3
            if near or dist < 0.05:
                want = yaw if yaw is not None else pose[2]
            else:                                        # face along the path, forwards or backwards: the base is
                want = math.atan2(vec[1], vec[0])        # 0.60 m wide that way and 0.75 m sideways
                if abs(wrap(want + math.pi - pose[2])) < abs(wrap(want - pose[2])) - 0.3:
                    want = wrap(want + math.pi)
            ea = wrap(want - pose[2])
            if d_goal < tol_d and (yaw is None or abs(wrap(yaw - pose[2])) < tol_a):
                self.env.step(base=[0, 0, 0], ticks=1)
                return {"ok": True, "pose": self.pose(3).round(3).tolist()}
            room = self.map.room(pose[:2]) >= self.p["TURN_ROOM"]
            v = min(speed, 0.9 * d_goal + 0.03) if k == len(path) - 1 else speed
            if abs(ea) > (0.6 if room else 0.3) and not (near and not room):
                v = 0.0                                  # turn on the spot first
            v = min(v, 0.25 + 2.0 * self.map.room(pose[:2]))     # slower where it is tight
            vm = vec / (dist + 1e-9) * v if d_goal >= tol_d else np.zeros(2)
            dv = vm - v_prev                             # ACCEL limit: no jolts for the torso (or what it holds)
            if np.linalg.norm(dv) > self.p["ACCEL"] * 3 * DT:
                vm = v_prev + dv / np.linalg.norm(dv) * self.p["ACCEL"] * 3 * DT
            v_prev = vm
            c, s = math.cos(pose[2]), math.sin(pose[2])
            vx, vy = c * vm[0] + s * vm[1], -s * vm[0] + c * vm[1]
            wz = float(np.clip(2.0 * ea, -wmax, wmax)) if room else float(np.clip(1.5 * ea, -0.4, 0.4))  # tight: slowly
            st = self.env.step(base=[vx, vy, wz], ticks=3)
            self.last = st
            self.nav_log.append((round(st["time_s"], 2), pose.round(3).tolist(), k, round(want, 2), bool(room),
                                 [round(st["joints"][j], 2) for j in TORSO[:3]]))
            pushed = [j for j in TORSO[:3] if abs(st["joints"][j] - self._torso_cmd.get(j, 0.0)) > self.p["PUSH_TOL"]]
            if pushed and not st.get("bump"):            # the upper body (or what the hand holds) touches something:
                st["bump"] = f"something pushing the upper body ({', '.join(pushed)})"   # the base does not feel it
            if st.get("bump"):
                self.env.step(base=[0, 0, 0], ticks=1)
                return {"ok": False, "why": "bump", "what": st["bump"], "pose": pose, "v_map": vm if v > 0 else
                        np.array([math.cos(pose[2]), math.sin(pose[2])])}
            if st.get("period_ended"):
                return {"ok": False, "why": "period ended"}
            od = st["odometry"]                          # smooth (drifts slowly): did the base move at all?
            hist.append((st["time_s"], od[0], od[1], od[2], abs(vx) + abs(vy) + abs(wz) > 0.02))
            old = [h for h in hist if h[0] < st["time_s"] - 3.0]
            if old and all(h[4] for h in hist if h[0] >= old[-1][0]) and math.hypot(od[0] - old[-1][1], od[1] -
                                                                                    old[-1][2]) < 0.01 and \
                    abs(wrap(od[2] - old[-1][3])) < 0.02:                 # commanded to move, did not for 3 s
                self.env.step(base=[0, 0, 0], ticks=1)
                if d_goal < self.p["NEAR_ENOUGH"]:         # blocked just short of a stand by furniture: the arm
                    return {"ok": True, "pose": self.pose(3).round(3).tolist(),   # makes up the rest
                            "note": f"stopped {d_goal:.2f} m short, blocked"}
                return {"ok": False, "why": "stuck", "pose": pose, "v_map": vm if np.linalg.norm(vm) > 0 else
                        np.array([math.cos(pose[2]), math.sin(pose[2])])}
        return {"ok": False, "why": "timeout", "pose": self.pose().round(3).tolist()}

    def dock(self):
        """Drive to the dock of map.json and take the installation's docking pose."""
        r = self.go_to(self.map.dock)
        return r if self.move_joints(DOCK_POSE) else r

    # ------------------------------------------------------------------ perception
    def look_at(self, xyz_robot, keep_hand=True, side="right", low=False):
        """Point the head camera at a robot-frame point: a balanced torso posture (lean / squat, torso_joint1-3)
        and the waist (torso_joint4). keep_hand: re-solve the arm so the hand (and what it holds) stays where it is
        in the robot frame. low: the lowest head that still sees it (under a shelf). -> the posture commanded."""
        q = self.q()
        tgt = np.asarray(xyz_robot, float)
        held = self.p["HELD_MASS"] if self.holding else 0.0
        lo, hi = self.p["HEAD_LOOK_PITCH"]
        keep_hand = keep_hand and bool(self.holding)
        free = [s for s in ARM if not (keep_hand and s == side)]
        for s in free:                                   # arms that hold nothing go out of the picture
            q.update({j: DRIVE_POSE[j] for j in ARM[s]})

        def miss(qq):
            p, R = self.kin.camera("head", qq)
            d = tgt - p
            return 1 - (-R[:, 2]) @ d / np.linalg.norm(d)

        def best_yaw(qq):
            r = optimize.minimize_scalar(lambda t: miss({**qq, "torso_joint4": t}), bounds=(-1.6, 1.6), method="bounded")
            return float(r.x), float(r.fun)

        # the least bending that brings the target within LOOK_TOL of the image centre (bending forward puts the
        # head under wall cabinets and range hoods); the waist turns the rest
        tol = math.radians(self.p["LOOK_TOL_DEG"])
        cands = []
        for t in [(0.0, 0.0, 0.0)] + [t for t in self.kin.balanced_torsos() if lo <= t[0] <= hi]:
            qq = {**q, **dict(zip(TORSO[:3], t)), "torso_joint4": 0.0}
            p, R = self.kin.camera("head", qq)
            d = tgt - p
            f = -R[:, 2]
            dp = math.atan2(-d[2], math.hypot(d[0], d[1])) - math.atan2(-f[2], math.hypot(f[0], f[1]))
            cands.append((10 * max(0.0, abs(dp) - tol) + sum(abs(x) for x in t) * 0.1 + (3 * p[2] if low else 0), t))
        best = None
        for _, t in sorted(cands)[:6]:
            qq = {**q, **dict(zip(TORSO[:3], t))}
            yaw, m = best_yaw(qq)
            qq["torso_joint4"] = yaw
            if keep_hand:
                c, ax, gy = self.kin.grasp(side, q)
                qa, err, _ = self.kin.ik(c, side, "top" if ax[2] < -0.7 else ax, qq, joints=ARM[side], held=held)
                if err > 0.02:
                    continue
                qq.update({j: qa[j] for j in ARM[side]})
            if max(abs(v) for v in self.kin.torso_torque(qq, held, side).values()) > self.p["TORSO_TORQUE_MAX"]:
                continue
            score = 10 * max(0.0, math.acos(min(1.0, max(-1.0, 1 - m))) - tol) + 0.1 * sum(abs(qq[j]) for j in TORSO[:3]) + \
                (3 * self.kin.camera("head", qq)[0][2] if low else 0)
            if best is None or score < best[0]:
                best = (score, qq)
        if best is None:                                 # nothing keeps the hand: turn the waist only
            best = (0, {**q, "torso_joint4": best_yaw(q)[0]})
        self.move_joints(best[1], speed=0.7)
        return best[1]

    def images(self, cams=("head", "head_depth")):     # -> {camera: image}; depth in mm (uint16)
        r = self.env.observe(images=list(cams))
        self.last = {k: v for k, v in r.items() if k != "images"}
        return {k: cv2.imdecode(np.frombuffer(base64.b64decode(b), np.uint8), cv2.IMREAD_UNCHANGED)
                for k, b in r["images"].items()}

    def backproject(self, pixels, depth_mm, q, cam="head"):
        """Pixels [[u, v], ...] + depth image -> robot-frame points (rows with no depth dropped)."""
        I = self.cams[cam]
        px = np.asarray(pixels, int).reshape(-1, 2)
        z = depth_mm[px[:, 1], px[:, 0]].astype(float) / 1000.0
        ok = z > 0
        px, z = px[ok], z[ok]
        X = (px[:, 0] - I["cx"]) / I["fx"] * z
        Y = -(px[:, 1] - I["cy"]) / I["fy"] * z
        pc = np.stack([X, Y, -z], 1)
        p, R = self.kin.camera(cam, q)
        return p + pc @ R.T

    def remember_scene(self, dep, q, stride=5, side="right"):
        """Keep the head depth points (robot frame, within 1.5 m) as the scene the arm must not run into; valid
        until the base moves. The robot's own hand (and what it holds) is left out."""
        vv, uu = np.mgrid[0:dep.shape[0]:stride, 0:dep.shape[1]:stride]
        P = self.backproject(np.stack([uu.ravel(), vv.ravel()], 1), dep, q)
        P = P[(np.linalg.norm(P[:, :2], axis=1) < 1.5) & (P[:, 2] > 0.05)]
        g = self.hand(side, q)
        P = P[~((np.linalg.norm(P[:, :2] - g[:2], axis=1) < 0.15) & (P[:, 2] < g[2] + 0.12))]
        self.scene = (P, spatial.cKDTree(P), spatial.cKDTree(P[:, :2])) if len(P) else None

    def arm_clear(self, q, side, keep_xy, keep_r, surface_z, margin=ARM_MARGIN):
        """No seen point within `margin` of the arm in posture q, and none (seen points are tops: solid below) within
        6 mm in plan of the open pads' outer faces and above their tips; except the surface and the object itself (keep_r: a
        radius, or a box (half minor, half major, minor axis) round keep_xy)."""
        if self.scene is None:
            return True
        P, tree, flat = self.scene
        p, R, _, links = self.kin.frames(side, q)
        o = [lp for ln, lp, _ in links if ln[-5:] in ("link2", "link4", "link5", "link6", "link7")] + [p]
        arm = [o[i] + (o[i + 1] - o[i]) * t for i in range(len(o) - 1) for t in np.linspace(0, 1, 4)]
        c = p + R @ self.kin.grasp_off[side]
        w = self.jaw / 2 + 0.009                                 # outer faces of the open jaw's finger pads
        tips = [c + R @ [dx, s, dz] for s in (w, -w) for dx in (-0.025, 0.0, 0.025) for dz in (-0.01, -0.035)]
        def ok(x):                                       # the surface, or the object itself (a disc or a box)
            d = np.asarray(x[:2]) - keep_xy[:2]
            a = np.asarray(keep_r[2][:2]) if isinstance(keep_r, tuple) else None
            return x[2] < surface_z + 0.015 or (np.hypot(*d) < keep_r if a is None else
                                                abs(d @ a) < keep_r[0] and abs(d[0] * a[1] - d[1] * a[0]) < keep_r[1])
        if any(not ok(P[k]) for idx in tree.query_ball_point(np.array(arm), margin) for k in idx):
            return False
        tips = np.array(tips)
        return not any(P[k][2] > t[2] - 0.003 and not ok(P[k])
                       for t, idx in zip(tips, flat.query_ball_point(tips[:, :2], 0.006)) for k in idx)

    def locate(self, word, min_score=0.4):
        """Detect `word` in the head camera now; -> hits (best first) with robot-frame and map-frame positions."""
        q = self.q()
        det = self.env.detect("head", word)["detections"]
        det = [d for d in det if d["score"] >= min_score]
        if not det:
            return []
        dep = self.images(["head_depth"])["head_depth"]
        pose = self.pose()
        self.remember_scene(dep, q)
        hits = []
        for d in det:
            P = self.backproject(d["pixels"], dep, q)
            if len(P) < 5:
                continue
            P = P[np.abs(P[:, 2] - np.median(P[:, 2])) < 0.4]
            # densify: every pixel of the box whose point lies with the detector's sample points (same object)
            x0, y0, x1, y1 = [int(round(v)) for v in d["box"]]
            vv, uu = np.mgrid[max(0, y0):min(dep.shape[0], y1 + 1), max(0, x0):min(dep.shape[1], x1 + 1)]
            D = self.backproject(np.stack([uu.ravel(), vv.ravel()], 1), dep, q)
            if len(D):
                tree = spatial.cKDTree(P)
                D = D[tree.query(D)[0] < 0.012]
                P = np.vstack([P, D])
            top = float(np.percentile(P[:, 2], 97))
            T = P[P[:, 2] > top - 0.008]
            if len(T) < 3:
                T = P
            c = np.median(T[:, :2], 0)
            xy = (T if len(T) >= 8 else P)[:, :2] - c             # the top face shows a thin thing's long side
            ev, evec = np.linalg.eigh(np.cov(xy.T) if len(xy) > 2 else np.eye(2))
            pr = (P[:, :2] - c) @ evec                          # extents along those axes (minor, major), robust
            ext = np.percentile(pr, 98, 0) - np.percentile(pr, 2, 0)
            rp = np.array([c[0], c[1], top])
            hits.append({"word": word, "score": d["score"], "robot_xyz": rp.round(3).tolist(),
                         "xyz": to_map(pose, rp).round(3).tolist(), "top_z": round(top, 3),
                         "minor_axis": evec[:, 0].round(3).tolist(), "extent": ext.round(3).tolist(),
                         "dist": round(float(np.linalg.norm(c)), 2), "box": d["box"],
                         "at_edge": bool(min(d["box"][0], d["box"][1]) < 4 or d["box"][2] > dep.shape[1] - 5 or
                                         d["box"][3] > dep.shape[0] - 5)})
        return hits

    def find(self, word, near=None, pans=(0.0, -0.6, 0.6, -1.2, 1.2)):
        """Look for `word` with the head: at a point of map.json (name) or a map xyz `near`, else around at table
        height; at a named point, if the head sees nothing, with the wrist camera (find_wrist).
        -> the best hit (closest to `near`) or None."""
        pose = self.pose()
        near_name = near
        if isinstance(near, str):
            pt = self.point(near)
            near = [*pt["drop_xy"], pt["height_m"]]
        base = to_robot(pose, np.asarray(near, float)) if near is not None else np.array([1.2, 0.0, 0.75])
        r = math.hypot(base[0], base[1])
        a0 = math.atan2(base[1], base[0])
        best = None
        looks = [(p, 1.0, False) for p in pans] + [(0.0, 0.65, False), (-0.5, 0.65, False), (0.5, 0.65, False),
                                                   (0.0, 1.0, True)]   # nearer the robot; from lower down
        for pan, k, low in looks:
            a = a0 + pan
            self.look_at([k * r * math.cos(a), k * r * math.sin(a), base[2]], low=low)
            hits = self.locate(word)
            if hits:
                key = (lambda h: np.linalg.norm(np.array(h["robot_xyz"][:2]) - base[:2])) if near is not None else \
                    (lambda h: -h["score"])
                best = min(hits, key=key)
                break
        if best and best["at_edge"]:                     # cut off by the image border: look straight at it
            self.look_at(best["robot_xyz"])
            hits = self.locate(word)
            if hits:
                best = min(hits, key=lambda h: np.linalg.norm(np.array(h["xyz"][:2]) - best["xyz"][:2]))
        if best is None and isinstance(near_name, str) and not self.holding:
            self.log(f"the head cannot see {word}; looking with the wrist camera")
            self.look_ahead()
            best = self.find_wrist(word, near_name)
        return best

    def find_wrist(self, word, near, side="right", back=0.3, up=0.12):
        """Look with the wrist camera (RGB, no depth) where the head cannot see (under a shelf): the hand goes level
        `back` m in front of the map.json point `near`, `up` m above its surface, camera looking forward and down.
        Position from the detector's pixels: rays meet the surface plane; the nearest meeting point is the
        object's front foot, its centre half a width further on. Coarser than the head (1-2 cm)."""
        pt = self.point(near) if isinstance(near, str) else near
        h, pose, I = pt["height_m"], self.pose(), self.cams["wrist_" + side]
        tgt = to_robot(pose, np.array([*pt["drop_xy"], h]))
        d = tgt[:2] / np.linalg.norm(tgt[:2])
        for dy in (0.0, -0.12, 0.12):
            look = np.array([*(tgt[:2] - d * back + [0, dy]), h + up])
            q, err, _ = self.kin.ik(look, side, "front", self.q())
            if err > 0.02:
                continue
            q = self.q(self.move_joints(q))
            det = [x for x in self.env.detect("wrist_" + side, word)["detections"] if x["score"] >= 0.4]
            if not det:
                continue
            p, R = self.kin.camera("wrist_" + side, q)
            hits = []
            for x in det:
                px = np.asarray(x["pixels"], float)
                ray = np.stack([(px[:, 0] - I["cx"]) / I["fx"], -(px[:, 1] - I["cy"]) / I["fy"], -np.ones(len(px))], 1) @ R.T
                ray = ray[ray[:, 2] < -1e-3]
                t = (h - p[2]) / ray[:, 2]
                f = (p + ray * t[:, None])[np.argmin(t)]
                dist = float(np.hypot(*(f[:2] - p[:2])))
                width = float(np.ptp(np.arctan2(ray[:, 1], ray[:, 0]))) * dist
                u = (f[:2] - p[:2]) / max(dist, 1e-6)
                c = f[:2] + u * width / 2
                dc = float(np.hypot(*(c - p[:2]))) - width / 2       # rays at the object's front face
                top = float(max(p[2] + r[2] * dc / max(np.hypot(r[0], r[1]), 1e-6) for r in ray))
                rp = np.array([c[0], c[1], max(top, h + 0.01)])
                hits.append({"word": word, "score": x["score"], "robot_xyz": rp.round(3).tolist(),
                             "xyz": to_map(pose, rp).round(3).tolist(), "top_z": round(rp[2], 3), "minor_axis": [1.0, 0.0],
                             "extent": [round(width, 3), round(width, 3)], "dist": round(float(np.linalg.norm(c)), 2),
                             "box": x["box"], "at_edge": False, "camera": "wrist_" + side})
            return self.drive_pose() and min(hits, key=lambda hh: np.linalg.norm(np.array(hh["robot_xyz"][:2]) - tgt[:2]))
        return self.drive_pose() and None

    def free_spots(self, point, radius=0.05, side="right"):
        """Free spots (robot frame, PLACE_SPOT order) for a footprint `radius` on a surface, seen now. -> (xy, h)"""
        pt = self.point(point) if isinstance(point, str) else point
        h = pt["height_m"]
        pose = self.pose()
        drop = to_robot(pose, np.array([*pt["drop_xy"], h]))
        self.look_at(drop)
        q = self.q()
        dep = self.images(["head_depth"])["head_depth"]
        self.remember_scene(dep, q, side=side)
        vv, uu = np.mgrid[0:dep.shape[0]:3, 0:dep.shape[1]:3]
        P = self.backproject(np.stack([uu.ravel(), vv.ravel()], 1), dep, q)
        R = self.p["PLACE_SEARCH_R"] + radius + 0.1
        P = P[np.linalg.norm(P[:, :2] - drop[:2], axis=1) < R]
        g = self.hand(side, q)
        P = P[~((np.linalg.norm(P[:, :2] - g[:2], axis=1) < 0.12) & (P[:, 2] < g[2] + 0.1))]   # own hand / held thing
        res = 0.02
        n = int(2 * R / res) + 1
        surf, occ = np.zeros((n, n), bool), np.zeros((n, n), bool)
        ij = np.floor((P[:, :2] - drop[:2] + R) / res).astype(int)
        ok = (ij >= 0).all(1) & (ij < n).all(1)
        ij, z = ij[ok], P[ok, 2]
        top = np.abs(z - h) < 0.012
        up = (z >= h + 0.012) & (z < h + 0.6)
        surf[ij[top, 0], ij[top, 1]] = True
        occ[ij[up, 0], ij[up, 1]] = True
        surf = ndimage.binary_closing(surf, iterations=1)
        k = int(math.ceil((radius + self.p["PLACE_MARGIN"]) / res))
        yy, xx = np.ogrid[-k:k + 1, -k:k + 1]
        disc = xx ** 2 + yy ** 2 <= k * k
        free = ndimage.binary_erosion(surf, disc) & ~ndimage.binary_dilation(occ, disc)
        cells = np.argwhere(free)
        xy = drop[:2] - R + (cells + 0.5) * res
        xy = xy[np.linalg.norm(xy - drop[:2], axis=1) <= self.p["PLACE_SEARCH_R"]]
        if self.p["PLACE_SPOT"] == "drop":
            xy = xy[np.argsort(np.linalg.norm(xy - drop[:2], axis=1))]
        else:
            xy = xy[np.argsort(np.linalg.norm(xy, axis=1))]
        return xy, h

    # ------------------------------------------------------------------ manipulation
    def plan_down_up(self, xyz, up_before, up_after, side="right", close_dir=None, min_z=None, held=0.0,
                     keep_r=0.08, surface_z=None, approach=None):
        """Whole-body posture with the grasp centre at xyz such that the arm alone can come straight down to it
        from `up_before` m above and go straight up `up_after` m. -> (q at xyz, descent plan, ascent plan) or None."""
        P = self.p
        xyz, ap = np.asarray(xyz, float), P["APPROACH"] if approach is None else approach
        vec = lambda v: np.asarray(v, float) if np.ndim(v) else np.array([0, 0, float(v)])   # m up, or a vector
        plans = {}

        def ok(q):
            plans["down"] = self.kin.line(q, xyz + vec(up_before), side, ap, plans.get("cd"), held=held)
            plans["up"] = self.kin.line(q, xyz + vec(up_after), side, ap, plans.get("cd"), held=P["HELD_MASS"])
            if plans["down"] is None or plans["up"] is None:
                return False
            sz = xyz[2] - 0.1 if surface_z is None else surface_z
            return all(self.arm_clear(qq, side, xyz[:2], keep_r, sz) for qq in (q, plans["down"][-1], plans["up"][-1]))

        tries = [(close_dir, 8, 1), (close_dir, 20, 3)]
        if close_dir is not None and not isinstance(ap, str):  # from the side: the jaw closes horizontally
            tries = tries[:2]
        elif close_dir is None:                            # a round thing: any jaw direction will do
            tries += [(d, 20, 3) for d in ([1, 0, 0], [0.7, -0.7, 0], [0, 1, 0], [0.7, 0.7, 0])]
        else:                                            # a long thing: across it, give or take 30 degrees
            a0 = math.atan2(close_dir[1], close_dir[0])
            tries += [([math.cos(a0 + da), math.sin(a0 + da), 0], 20, 3) for da in (0.25, -0.25, 0.5, -0.5)]
        for cd, nt, ns in tries:
            plans["cd"] = cd
            q, err, _ = self.kin.ik(xyz, side, ap, self.q(), cd, min_z=min_z, held=held, accept=ok,
                                    n_torso=nt, n_seeds=ns)
            if err <= IK_TOL and ok(q):
                break
        else:
            return None
        return q, plans["down"][::-1][1:] + [q], plans["up"], plans["cd"]

    def shift_base(self, xy_robot, want=(0.55, -0.2), max_m=0.3):
        """Slide the base (no turning) so that a robot-frame point comes to `want`; at most max_m, slowly."""
        d = np.asarray(xy_robot[:2], float) - np.asarray(want)
        n = float(np.linalg.norm(d))
        if n < 0.02:
            return {"ok": True, "moved": [0.0, 0.0], "dyaw": 0.0}
        d = d / n * min(n, max_m)
        if self.scene is not None and d[0] > 0:          # not into the counter: its edge in front, from the depth
            P = self.scene[0]
            ahead = P[(np.abs(P[:, 1] - d[1]) < 0.35) & (P[:, 0] > 0.15) & (P[:, 2] > 0.3)]
            if len(ahead):
                d[0] = min(d[0], max(0.0, float(np.percentile(ahead[:, 0], 2)) - 0.25 - self.p["BASE_TO_EDGE"]))
        if np.linalg.norm(d) < 0.01:
            return {"ok": True, "moved": [0.0, 0.0], "dyaw": 0.0}
        T = float(np.linalg.norm(d)) / 0.15
        o0, scene = np.array(self.state()["odometry"]), self.scene
        st = self.drive(d[0] / T, d[1] / T, 0.0, T)
        o1 = np.array(self.env.step(base=[0, 0, 0], ticks=2)["odometry"])
        moved = to_robot((0.0, 0.0, o0[2]), np.array([o1[0] - o0[0], o1[1] - o0[1], 0.0]))   # odometry: smooth
        dyaw = wrap(o1[2] - o0[2])
        if scene is not None:                            # what it saw, in the new robot frame
            P = to_robot((moved[0], moved[1], dyaw), scene[0])
            self.scene = (P, spatial.cKDTree(P), spatial.cKDTree(P[:, :2]))
        return {"ok": not st.get("bump"), "moved": [round(float(moved[0]), 3), round(float(moved[1]), 3)],
                "dyaw": round(dyaw, 4), "bump": st.get("bump")}

    def pick(self, what, side="right", near=None):
        """Top-down grasp of `what` (a word or a find/locate hit) in reach (slides the base up to 0.3 m): jaw open to
        its width, pads GRASP_DEPTH below the top, GRIP_FORCE, LIFT_HEIGHT at LIFT_SPEED, carry. -> {ok, why, open}"""
        P = self.p
        hit = what if isinstance(what, dict) else self.find(what, near=near)
        if not hit:
            return {"ok": False, "why": f"cannot see {what}"}
        word = hit["word"]
        for attempt in range(2):
            x, y, top = hit["robot_xyz"]
            sup = self._support(hit)
            minor, major = hit["extent"]
            cd = [*hit["minor_axis"], 0.0] if major > 1.3 * max(minor, 0.02) else None     # long: across it
            keep = (minor / 2 + 0.008, major / 2 + 0.015, cd) if cd else major / 2 + 0.015   # its own points
            g_z = max(top - P["GRASP_DEPTH"], sup + P["FINGER_LEN"] + P["TIP_CLEAR"])
            self.jaw = min(P["GRIP_OPEN"], (minor if cd else major) + 2 * P["PICK_SPARE"])  # round: its diameter
            up, ap, gx, gy = top - g_z + P["FINGER_LEN"] + P["PREGRASP_UP"], P["APPROACH"], x, y
            u = np.array([x, y, 0.0]) / math.hypot(x, y)       # from the side: how wide it is seen from the robot
            across = minor if cd and abs(np.dot(cd[:2], [-u[1], u[0]])) > 0.9 else major
            if P["SIDE_GRASP_H"] and top - sup > P["SIDE_GRASP_H"] and across < 0.09:    # a bottle by its belly,
                off = 0.02 if across == major else (minor + major - across) / 2 - 0.005    # a box by its near end
                ap, cd, g_z = u, [-u[1], u[0], 0.0], sup + max(0.04, P["SIDE_GRASP_AT"] * (top - sup))
                gx, gy, up = x - off * u[0], y - off * u[1], -0.12 * u   # pads 4 cm in; comes in level, 12 cm back
                self.jaw = min(P["GRIP_OPEN"], across + 2 * P["PICK_SPARE"])
            self.log(f"pick {word} at robot {np.round([x, y, top], 3).tolist()} (surface {sup:.2f}, grasp z {g_z:.3f}"
                     f"{', from the side' if not isinstance(ap, str) else ''})")
            self.look_ahead()
            plan = self.plan_down_up([gx, gy, g_z], up, P["LIFT_HEIGHT"], side, cd, sup + P["ELBOW_CLEAR"],
                                     keep_r=keep, surface_z=sup, approach=ap)
            if plan or attempt:
                break
            self.log("out of reach from here; sliding the base closer")
            self.look_ahead()
            m = self.shift_base([x, y])                   # the object in the new robot frame (odometry)
            hit = {**hit, "robot_xyz": to_robot((m["moved"][0], m["moved"][1], m["dyaw"]),
                                                np.array(hit["robot_xyz"])).round(3).tolist()}
        if not plan:
            return {"ok": False, "why": "out of reach, or no way straight down onto it without touching what the head saw next to it"}
        q_g, down, lift = plan[:3]
        self.gripper(self.jaw, P["GRIP_FORCE"], side, seconds=0.1)
        self.reach_over(down[0], side)
        cd, pre = plan[3], down[0]
        for attempt in range(2):                         # the hand landed on it (jaw pushed open, hand high):
            q_c, off = self.servo_hand(pre, side, ap, cd)                    # back up, re-aim, once more
            g = np.array([gx, gy, g_z]) + off
            down = self.kin.line(q_c, g, side, ap, cd) or down[1:]
            self.move_hand(None, side, speed=P["DESCEND_SPEED"], plan=down)
            st = self.state()
            if st["grippers"][side]["open"] < self.jaw + 0.004 and self.hand(side, self.q(st))[2] < g[2] + 0.015:
                break
            self.log("the hand came down on the object; up and again")
            self.move_hand(None, side, speed=P["LIFT_SPEED"], plan=down[::-1][1:] + [q_c])
        self.gripper(0.0, P["GRIP_FORCE"], side, seconds=0.8)
        lift = self.kin.line(down[-1], g + [0, 0, P["LIFT_HEIGHT"]], side, ap, cd, held=P["HELD_MASS"]) or lift
        self.move_hand(None, side, speed=P["LIFT_SPEED"], plan=lift)
        o = self.gripper(0.0, P["GRIP_FORCE"], side, seconds=0.2)["open"]
        if o < P["HELD_MIN_OPEN"]:
            self.gripper(P["GRIP_OPEN"], P["GRIP_FORCE"], side, seconds=0.3)
            self.holding = None
            up = self.kin.line(self.q(), self.hand(side) + [0, 0, 0.12], side, ap)   # straight up first: no
            self.move_hand(None, side, plan=up) if up else None                     # sweep through neighbours
            self.drive_pose()
            return {"ok": False, "why": "nothing in the gripper after lifting (missed or slipped)", "open": o}
        self.holding = {"word": word, "below": g_z - sup, "radius": max(0.03, major / 2), "side": side,
                        "side_grasp": not isinstance(ap, str), "off": 0.0 if isinstance(ap, str) else off}
        z = self.withdraw(side, keep_xy=[x, y], keep_r=major / 2 + 0.04)      # carry it above the neighbours
        self.carry_pose(z=max(z, sup + self.holding["below"] + 0.05), side=side)
        o = self.last["grippers"][side]["open"]
        if o < P["HELD_MIN_OPEN"]:
            self.holding = None
            return {"ok": False, "why": "dropped it on the way to the carry pose", "open": o}
        return {"ok": True, "open": round(o, 4), "grasp": [round(x, 3), round(y, 3), round(g_z, 3)]}

    def _support(self, hit):
        """Height of the surface an object stands on: the map.json point under it, else its top minus 10 cm."""
        c = [(math.hypot(hit["xyz"][0] - pt["drop_xy"][0], hit["xyz"][1] - pt["drop_xy"][1]), pt["height_m"])
             for pt in self.map.points.values() if pt["height_m"] < hit["top_z"] < pt["height_m"] + 0.5]
        c = [x for x in c if x[0] < 1.2]
        return min(c)[1] if c else hit["top_z"] - 0.10

    def look_ahead(self):                              # waist and torso straight (a held thing stays put)
        q = self.q()
        if max(abs(q[j]) for j in TORSO) > 0.02:
            c, ax, _ = self.kin.grasp("right", q)
            new = {**q, **{j: 0.0 for j in TORSO}}
            if self.holding:
                qa, err, _ = self.kin.ik(c, "right", "top" if ax[2] < -0.7 else ax, new, joints=ARM["right"])
                if err < 0.02:
                    new.update({j: qa[j] for j in ARM["right"]})
            self.move_joints(new, speed=0.7)

    def place(self, point, xy=None, side="right"):
        """Put it down on the surface (name) it stands at: a free spot (PLACE_SPOT) or map xy, RELEASE_HEIGHT, OPEN_TIME."""
        P = self.p
        if not self.holding:                             # (a new process: set bot.holding by hand)
            return {"ok": False, "why": "not holding anything"}
        o = self.state()["grippers"][side]["open"]
        if o < P["HELD_MIN_OPEN"]:
            self.holding = None
            return {"ok": False, "why": f"the jaw is closed ({o:.3f} m): it dropped what it held on the way"}
        pt = self.point(point) if isinstance(point, str) else point
        h = pt["height_m"]
        if xy is None:
            spots, h = self.free_spots(pt, self.holding["radius"], side)
        else:
            spots = to_robot(self.pose(), np.array([[xy[0], xy[1], h]]))[:, :2]
        if not len(spots):
            self.log("no free spot seen; using the drop point")
            spots = to_robot(self.pose(), np.array([[*pt["drop_xy"], h]]))[:, :2]
        self.look_ahead()
        below = self.holding["below"]
        self.jaw = P["GRIP_OPEN"]                         # the release opens the jaw fully
        z_rel = h + P["RELEASE_HEIGHT"] + below
        plan, sg, self.slid = None, self.holding.get("side_grasp"), None
        for attempt in range(2):
            for s in spots[:60:3][:12]:
                ap, cd, g0, back = P["APPROACH"], None, np.array([s[0], s[1], z_rel]), P["RETREAT_UP"]
                if sg:                                   # held from the side: down level (a shelf: in level), out back
                    u = np.array([s[0], s[1], 0.0]) / math.hypot(s[0], s[1])
                    ap, cd, g0, back = u, [-u[1], u[0], 0.0], g0 - self.holding.get("off", 0.02) * u, -0.12 * u
                plan = self.plan_down_up(g0, -0.12 * u + [0, 0, 0.01] if sg and pt.get("approach") == "front" else 0.10,
                                         back, side, cd, h + P["ELBOW_CLEAR"], approach=ap,
                                         held=P["HELD_MASS"], keep_r=self.holding["radius"] + 0.04, surface_z=h)
                if plan:
                    break
            if plan or attempt or not len(spots):
                break
            self.log("no reachable spot from here; sliding the base")   # e.g. a spot on the left, low
            m = self.shift_base(spots[0])
            self.slid = m["moved"]
            spots = to_robot((m["moved"][0], m["moved"][1], m["dyaw"]), np.c_[spots, np.zeros(len(spots))])[:, :2]
        if not plan:
            return {"ok": False, "why": "no reachable free spot"}
        q_r, down, up, cd = plan
        self.log(f"place on {pt.get('name', point)} at robot {np.round([s[0], s[1], h], 3).tolist()}")
        self.reach_over(down[0], side, held=P["HELD_MASS"])
        q_c, off = self.servo_hand(down[0], side, ap, cd)
        g = g0 + off
        down = self.kin.line(q_c, g, side, ap, cd, held=P["HELD_MASS"]) or down[1:]
        self.move_hand(None, side, speed=P["DESCEND_SPEED"], plan=down)
        up = self.kin.line(down[-1], g + (back if np.ndim(back) else [0, 0, back]), side, ap, cd) or up
        steps = max(1, int(round(P["OPEN_TIME"] / DT)))
        for k in range(1, steps + 1):
            self.last = self.env.step(grippers={side: {"open": P["GRIP_OPEN"] * k / steps}}, ticks=1)
        self.env.step(ticks=int(round(P["RETREAT_WAIT"] / DT))) if P["RETREAT_WAIT"] > 0 else None
        self.move_hand(None, side, speed=P["LIFT_SPEED"], plan=up)
        self.holding = None
        self.gripper(0.0, P["GRIP_FORCE"], side, seconds=0.1)
        self.drive_pose()
        if self.slid:                                    # back to where it stood (the way out is from there)
            self.drive(-self.slid[0] / 1.5, -self.slid[1] / 1.5, 0.0, 1.5)
        return {"ok": True, "robot_xy": np.round(s, 3).tolist(), "xy": to_map(self.pose(), [s[0], s[1], h])[:2].round(3).tolist()}

    def deliver(self, word, to, frm=None):
        """Go to `frm` (a map.json point; None: pick from here), pick `word`, go to `to`, place (PLACE_SPOT)."""
        if frm:
            if not (r := self.go_to(frm))["ok"]:
                return {"ok": False, "why": f"go to {frm}: {r['why']}"}
        if not (r := self.pick(word, near=frm))["ok"]:
            return {"ok": False, "why": f"pick: {r['why']}"}
        self.carry_pose(z=self.point(to)["height_m"] + self.holding["below"] + 0.15)
        if not (r := self.go_to(to))["ok"]:
            return {"ok": False, "why": f"go to {to}: {r['why']}", "holding": self.holding}
        return {"ok": (r := self.place(to))["ok"], "why": r.get("why"), "placed": r.get("xy")}

    # ------------------------------------------------------------------ chores (factory: first come, first served)
    def next_chore(self):
        """The pending chore asked first, or None."""
        return min([c for c in self.env.chores() if c.get("status") == "pending"], key=lambda c: c.get("asked", ""),
                   default=None)

    def serve_request(self, chore, item_word, from_point, to_point):
        """Example routine: begin the chore, deliver the item, report done (the factory software says nothing)."""
        cid = chore["id"] if isinstance(chore, dict) else chore
        self.env.chore_begin(cid)
        r = self.deliver(item_word, to_point, frm=from_point)
        if self.holding and self.go_to(from_point)["ok"]:     # could not place: put it back where it came from
            self.place(from_point)
        done = self.env.chore_done(cid)
        return {**r, "chore": done}


# ----------------------------------------------------------------------------------- command line
def main(argv):
    cmd, a = (argv[0], argv[1:]) if argv else ("help", [])
    if cmd not in ("go", "look", "pick", "place", "deliver", "dock", "chores"):
        return print(__doc__)
    from client import Env
    bot = Robot(Env())
    bot.holding = {"word": "?", "below": 0.06, "radius": 0.05, "side": "right"} if cmd == "place" else None   # a guess
    near = a[1] if len(a) > 1 else None
    out = {"go": lambda: bot.go_to(a[0] if len(a) == 1 else [float(v) for v in a]), "look": lambda: bot.find(a[0], near),
           "pick": lambda: bot.pick(a[0], near=near), "place": lambda: bot.place(a[0]), "dock": bot.dock,
           "deliver": lambda: bot.deliver(a[0], a[2], frm=a[1]), "chores": bot.env.chores}[cmd]()
    print(json.dumps(out, indent=1, default=lambda o: np.asarray(o).tolist()))


if __name__ == "__main__":
    main(sys.argv[1:])
