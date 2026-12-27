#!/usr/bin/env python3
"""Reference solution of home-toddler-visit-1d-nav: one whole day, start to end, with the robot's own calls only.

It uses what every robot in the nav kit has (client.py and kinematics.json): go_to() for the base, localize() for where
it really stands, and step() for the rest: the last centimetres of the base, the hand and the jaw. Two things are
written in instead of found out, because this is a reference and not an examinee: where the things stand, and what the
people answer when they are asked (see the four functions at the end). It asks them anyway, so that the day's record
shows the questions a robot has to put.
"""
from __future__ import annotations

import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, "/opt/factory")
from client import Env, EnvError  # noqa: E402

DT = 0.05                                    # s, one tick of the robot's control
ARM = [f"right_arm_joint{i}" for i in range(1, 8)]
TORSO = ["torso_joint1", "torso_joint2", "torso_joint3"]
ARM_RATE, TORSO_RATE = 1.0, 0.45             # rad/s; the robot's limits are 1.5 and 0.6
FORWARD, LEFT, UP = np.eye(3)                # robot frame: x forward, y left, z up

# --------------------------------------------------------------------------------------------- the flat on this morning
SURFACE_Z = {"q_night": 0.62, "sofa_table": 0.55, "counter": 0.85, "dining": 0.76, "top_shelf": 1.46}
# Things: how the hand comes ("front": level, "top": from above), how far above the surface its grasp centre takes the
# thing, how wide the thing is between the pads, and how far short of its middle the grasp centre stops (the pads reach
# 4 cm beyond the grasp centre, the palm is 3 cm behind it).
THINGS = {
    "tablets":  {"how": "front", "grip": 0.055, "wide": 0.054, "short": 0.004},
    "cleaner":  {"how": "front", "grip": 0.080, "wide": 0.062, "short": 0.010},
    "crackers": {"how": "top", "grip": 0.120, "wide": 0.040, "short": 0.0},
}
BEDSIDE = ("q_night", -4.578, 10.297)        # Qing's tablets, on her bedside table
SOFA_TABLE = ("sofa_table", 3.316, 4.804)    # the cleaner, on the little table by the sofa
CRACKERS = ("counter", 4.589, 1.624)         # the gluten-free crackers, on the kitchen counter
AFTER_LUNCH = ("dining", 2.071, 2.602)       # where Yuan leaves the cleaner on the dining table
SHELF_LEFT = ("top_shelf", -0.930, 2.580)    # two free places on the shelf above the wine rack
SHELF_RIGHT = ("top_shelf", -0.930, 2.840)
FOR_MIA = ("dining", 2.150, 3.000)           # a free place on the dining table, in front of Lan

# Where the robot stands for a point: how far the point is ahead of the middle of the base, how far to its right, and
# which way the robot faces (degrees on the map).
STAND = {
    ("q_night", "front"):    (0.70, 0.08, 180.0),
    ("sofa_table", "front"): (0.70, 0.16, 90.0),
    ("counter", "top"):      (0.576, 0.11, 270.0),
    ("dining", "front"):     (0.70, 0.16, 180.0),
    ("dining", "top"):       (0.65, 0.08, 180.0),
    ("top_shelf", "front"):  (0.62, 0.30, 180.0),
}
STEP_BACK = 0.34                             # m: the hand goes up to the shelf's height this far from it, not under it
SLIP = 0.018                                 # m: a thing held level creeps this much along the pads on the way
IN = 0.14                                    # m: the straight way in to a thing on a table
CARRY = {"front": (0.34, -0.28, 1.10), "top": (0.25, -0.25, 0.86)}     # the held thing in front of an upright body
CLOSE = (0.26, -0.05, 1.10)                  # and, for the doors, across the chest, no wider than the base
OVER = dict(zip(TORSO + ARM, (-0.03, 0.02, -0.07, -1.14, -0.04, 1.27, -0.72, 0.38, 0.64, 1.32)))      # fingers down, in
                                             # front of the body, all joints far from their stops: the start for "top"


class Trouble(Exception):
    pass


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# --------------------------------------------------------------------------------------------- the arm's kinematics
def rotation(q):
    w, x, y, z = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def turn(axis, t):
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + math.sin(t) * k + (1 - math.cos(t)) * k @ k


class Hand:
    """Forward and inverse kinematics of the right hand from kinematics.json (robot frame)."""

    def __init__(self, K: dict, side: str = "right"):
        self.z0 = float(K["base_z"])
        self.links = [(np.array(L["pos"], float), rotation(L["quat_wxyz"]), L["joint"]) for L in K["chains"][side]]
        self.range = {L["joint"]["name"]: L["joint"]["range"] for L in K["chains"][side] if L["joint"]}
        g = K["grasp_centre"][side]
        self.centre, self.fingers = np.array(g["pos"], float), np.array(g["approach_axis"], float)
        self.jaw = np.array(g.get("closing_axis", [0.0, 1.0, 0.0]), float)

    def pose(self, q):
        """-> grasp centre, where the fingers point, the line the jaw closes on, and per joint (axis, a point on it)"""
        R, p, joints = np.eye(3), np.array([0.0, 0.0, self.z0]), {}
        for pos, Rl, j in self.links:
            p, R = p + R @ pos, R @ Rl
            if j:
                axis, at = np.array(j["axis"], float), np.array(j["pos"], float)
                joints[j["name"]] = (R @ axis, p + R @ at)
                Rj = turn(axis, float(q[j["name"]]))
                p, R = p + R @ (at - Rj @ at), R @ Rj
        return p + R @ self.centre, R @ self.fingers, R @ self.jaw, joints

    def solve(self, q, xyz, how, jaw=None, joints=ARM, rounds=300, aside=0.0):
        """Joint angles near q that bring the grasp centre to xyz, level and forward ("front", the jaw closing sideways
        and the wrist camera up: below, it would meet the table; turned to the left by `aside` rad) or fingers down
        ("top", the jaw closing along `jaw`, either way round, if one is given).
        -> (angles, position error m, direction error rad)"""
        q, xyz = dict(q), np.asarray(xyz, float)
        fingers = turn(UP, aside) @ FORWARD if how == "front" else -UP
        jaw = turn(UP, aside) @ LEFT if how == "front" else jaw
        lo = np.array([self.range[j][0] + 0.02 for j in joints])
        hi = np.array([self.range[j][1] - 0.02 for j in joints])
        weigh = np.array([0.35 if j in TORSO else 1.0 for j in joints])       # rather the arm than the back
        middle = np.array([0.0 if j in TORSO else (a + b) / 2 for j, a, b in zip(joints, lo, hi)])
        ease = 0.04 if how == "top" else 0.0             # fingers down is near the end of the wrist's range: off its stops
        eased = 0
        for _ in range(rounds):
            c, f, w, ax = self.pose(q)
            A = np.array([ax[j][0] for j in joints])
            O = np.array([ax[j][1] for j in joints])
            e, J = [xyz - c, 0.3 * np.cross(f, fingers)], [np.cross(A, c - O).T, 0.3 * A.T]
            if jaw is not None:
                w = w if how == "front" or w @ jaw >= 0 else -w
                e.append(0.3 * np.cross(w, jaw))
                J.append(0.3 * A.T)
            e, now, w = np.concatenate(e), np.array([q[j] for j in joints]), weigh
            eased += e @ e < 1e-8
            if eased > (10 if ease else 0):
                break
            for _ in range(3):                           # (a joint at its stop does not take part)
                Jw = np.vstack(J) * w
                reach = Jw.T @ np.linalg.inv(Jw @ Jw.T + 4e-4 * np.eye(len(e)))
                off_stops = ease * (middle - now)
                step = w * (reach @ e + off_stops - reach @ (Jw @ off_stops))
                stuck = ((now <= lo) & (step < 0)) | ((now >= hi) & (step > 0))
                if not (stuck & (w > 0)).any():
                    break
                w = np.where(stuck, 0.0, w)
            step *= min(1.0, 0.15 / max(1e-9, np.abs(step).max()))
            q.update(zip(joints, np.clip(now + step, lo, hi).tolist()))
        c, f, w, _ = self.pose(q)
        off = math.acos(float(np.clip(f @ fingers, -1, 1)))
        if jaw is not None:
            off = max(off, math.acos(float(np.clip(w @ jaw if how == "front" else abs(w @ jaw), -1, 1))))
        return q, float(np.linalg.norm(xyz - c)), off


# --------------------------------------------------------------------------------------------- the robot
class Robot:
    def __init__(self, env: Env, kinematics: dict):
        self.env, self.hand = env, Hand(kinematics)
        self.at = None                                       # (x, y, yaw) on the map, measured
        self.cmd, self.sag = None, np.zeros(3)               # the last joint command, and what it leads the target by

    # ---- the base
    def look_where(self, n=120):
        """The mean of n readings of the localisation: one alone is a couple of centimetres and a degree off, this many
        a couple of millimetres."""
        r = [self.env.localize() for _ in range(n)]
        self.at = (float(np.mean([p["x"] for p in r])), float(np.mean([p["y"] for p in r])),
                   math.atan2(np.mean([math.sin(p["yaw"]) for p in r]), np.mean([math.cos(p["yaw"]) for p in r])))

    def drive(self, x, y, yaw, carrying=False):
        for _ in range(3):
            r = self.env.go_to([x, y, yaw], keep_arms=carrying)
            log(f"  go_to ({x:.2f}, {y:.2f}, {yaw:.0f}):", "there" if r["ok"] else r.get("why"))
            if r["ok"] or r.get("near"):
                break
        if r["off_m"] > 0.3:
            raise Trouble(f"{r['off_m']} m from where it should stand")
        self.settle(x, y, yaw)

    def settle(self, x, y, yaw):
        """The last centimetres: go_to() ends within a few centimetres and degrees of the point, and the arm has little to
        spare."""
        for _ in range(5):
            self.look_where()
            dx, dy, a = x - self.at[0], y - self.at[1], self.at[2]
            e = [math.cos(a) * dx + math.sin(a) * dy, -math.sin(a) * dx + math.cos(a) * dy,
                 (math.radians(yaw) - a + math.pi) % (2 * math.pi) - math.pi]
            if math.hypot(dx, dy) < 0.012 and abs(e[2]) < 0.015:
                return
            n = int(math.ceil(max(math.hypot(dx, dy) / 0.12, abs(e[2]) / 0.25, 0.3) / DT))
            st = self.env.step(base=[v / (n * DT) for v in e], ticks=n)
            self.env.step(base=[0, 0, 0], ticks=6)
            if st.get("bump"):
                raise Trouble("touched something with the base")
        log(f"  stands {math.hypot(dx, dy) * 100:.1f} cm from where it should")

    def roll(self, d):
        """Straight ahead (or back), slowly, whatever the hand holds."""
        n = int(math.ceil(abs(d) / 0.12 / DT))
        st = self.env.step(base=[d / (n * DT), 0, 0], ticks=n)
        self.env.step(base=[0, 0, 0], ticks=6)
        if st.get("bump"):
            raise Trouble("touched something with the base")
        self.look_where()

    def local(self, x, y, z):
        """A point of the map in the robot frame."""
        dx, dy, a = x - self.at[0], y - self.at[1], self.at[2]
        return np.array([math.cos(a) * dx + math.sin(a) * dy, -math.sin(a) * dx + math.cos(a) * dy, z])

    # ---- the hand
    def q(self):
        return dict(self.env.step(ticks=1)["joints"])

    def to_joints(self, q):
        now = self.q()
        need = max([abs(q[j] - now[j]) / ARM_RATE for j in ARM] + [abs(q[j] - now[j]) / TORSO_RATE for j in TORSO])
        n = int(math.ceil(need / DT)) + 5
        while n > 0:
            self.env.step(joints={j: q[j] for j in ARM + TORSO}, ticks=min(n, 100))
            n -= 100
        self.cmd = dict(q)

    def solve(self, q, xyz, how, jaw, back=True):
        """The arm alone if it can, else (back) with the back; with the fingers down always both."""
        s = self.hand.solve(q, xyz, how, jaw, joints=ARM if how == "front" else TORSO + ARM, rounds=150)
        if s[1] > 0.004 and back and how == "front":
            s = min(s, self.hand.solve(q, xyz, how, jaw, joints=TORSO + ARM), key=lambda t: t[1] + 0.02 * t[2])
        if s[1] > 0.012:
            raise Trouble(f"the hand cannot get to {np.round(xyz, 3).tolist()} ({s[1] * 100:.1f} cm short)")
        return s[0]

    def aim(self, xyz, how, jaw=None, near=None):
        """The hand to xyz exactly: move, measure what the joints really are (the arm hangs a little under its own
        weight and what it holds), correct. `near`: joint angles to start the search from, else those it has."""
        want, q, sag = np.asarray(xyz, float), {**self.q(), **(near or {})}, np.zeros(3)
        for _ in range(4):
            q = self.solve(q, want + sag, how, jaw)
            self.to_joints(q)
            self.env.step(ticks=6)
            self.sag = sag
            miss = want - self.hand.pose(self.q())[0]
            if np.linalg.norm(miss) < 0.004:
                break
            sag = sag + miss

    def slide(self, to, how, jaw=None, speed=0.08, back=True):
        """From where the hand was sent last straight to `to`, a centimetre at a time, no faster than the joints go."""
        to, frm = np.asarray(to, float), self.hand.pose(self.cmd)[0] - self.sag
        n = max(1, int(math.ceil(np.linalg.norm(to - frm) / 0.01)))
        q = self.cmd
        for k in range(1, n + 1):
            new = self.solve(q, frm + (to - frm) * k / n + self.sag, how, jaw, back)
            turn_s = max(abs(new[j] - q[j]) for j in ARM) / ARM_RATE
            self.env.step(joints={j: new[j] for j in ARM + TORSO}, ticks=int(math.ceil(max(0.01 / speed, turn_s) / DT)))
            q = new
        self.cmd = q
        self.env.step(ticks=5)

    def over(self, p, jaw, carrying):
        """Fingers down over p: up in front of the body first, then across at that height, over what stands there."""
        self.aim([0.36, p[1], p[2]], "top", jaw, None if carrying else OVER)
        self.slide(p, "top", jaw, speed=0.12)

    def upright(self, xyz, how):
        """The big move with a straight back: to carry, and up to the shelf (a bent back brings the head into it)."""
        q = {**self.q(), **{j: 0.0 for j in TORSO}}
        q, err, _ = self.hand.solve(q, xyz, how)
        if err > 0.03:
            raise Trouble(f"cannot hold the hand at {np.round(xyz, 2).tolist()} with a straight back")
        self.to_joints(q)
        self.sag = np.zeros(3)

    def rise(self, to):
        """What the hand holds, level, between the carrying height and the shelf's, with a straight back."""
        self.slide(to, "front", speed=0.12, back=False)

    def swing(self, inward):
        """What the hand holds, level all the way, from CARRY["front"] to CLOSE with the fingers to the left, or back."""
        frm, to, q = np.array(CARRY["front"]), np.array(CLOSE), self.cmd
        for k in range(1, 25):
            f = k / 24 if inward else 1 - k / 24
            new = self.hand.solve(q, frm + (to - frm) * f, "front", aside=f * math.pi / 2)[0]
            turn_s = max(abs(new[j] - q[j]) for j in ARM) / ARM_RATE
            self.env.step(joints={j: new[j] for j in ARM + TORSO}, ticks=int(math.ceil(turn_s / DT)) + 1)
            q = new
        self.cmd = q
        self.env.step(ticks=5)

    def jaw(self, wide, seconds=0.6, force=60.0):
        st = self.env.step(grippers={"right": {"open": float(np.clip(wide, 0.0, 0.1)), "force": force}},
                           ticks=int(round(seconds / DT)))
        return st["grippers"]["right"]["open"]

    # ---- taking and putting
    def across(self):
        """The direction on the map across the boxes on the counter (their short side: north-south), robot frame."""
        a = self.at[2]
        return np.array([math.sin(a), math.cos(a), 0.0])

    def come_to(self, surface, how, x, y, high, short, carrying):
        """In front of a point, the hand `high` above the surface and a short straight way from it. -> where the grasp
        centre has to go, `short` of that point, robot frame"""
        ahead, right, yaw = STAND[surface, how]
        a = math.radians(yaw)
        stand = (x - ahead * math.cos(a) - right * math.sin(a), y - ahead * math.sin(a) + right * math.cos(a), yaw)
        short = short * FORWARD
        if surface == "top_shelf":                      # up in the open, then in with the base, the arm stretched out
            self.drive(stand[0] + STEP_BACK, stand[1], yaw, carrying)       # (facing 180 degrees, back is +x)
            if carrying:
                self.swing(inward=False)
            up = self.local(x, y, SURFACE_Z[surface] + high) - short - STEP_BACK * FORWARD
            self.rise(up) if carrying else self.upright(up, how)
            self.aim(up, how)
            self.roll(STEP_BACK)
            self.aim(self.local(x, y, SURFACE_Z[surface] + high) - short, how)
            self.look_where()                           # (the base gives a little when the arm moves: once more)
            return self.local(x, y, SURFACE_Z[surface] + high) - short
        self.drive(*stand, carrying)
        if carrying and how == "front":
            self.swing(inward=False)
        p = self.local(x, y, SURFACE_Z[surface] + high) - short
        if how == "top":
            self.over([p[0], p[1], max(p[2] + 0.10, 1.07)], self.across(), carrying)
        else:
            self.aim(p - IN * FORWARD, how)
        self.look_where()
        return self.local(x, y, SURFACE_Z[surface] + high) - short

    def leave(self, surface, p, how):
        """Out the way it came: from the shelf with the base, else with the hand."""
        if surface == "top_shelf":
            self.roll(-STEP_BACK)
        else:
            self.slide(p - 0.20 * FORWARD if how == "front" else [0.36, p[1], p[2]], how, speed=0.12)

    def take(self, name, surface, x, y):
        T = THINGS[name]
        self.jaw(T["wide"] + 0.04)
        p = self.come_to(surface, T["how"], x, y, T["grip"], T["short"], carrying=False)
        self.jaw(T["wide"] + 0.04)
        self.slide(p, T["how"], self.across() if T["how"] == "top" else None)
        self.jaw(0.0, seconds=1.0)
        lift = (0.025 if surface == "top_shelf" else 0.10) * UP
        self.slide(p + lift, T["how"], speed=0.10)
        self.leave(surface, p + lift, T["how"])
        if surface == "top_shelf":
            self.rise(CARRY["front"])
        else:
            self.upright(CARRY[T["how"]], T["how"])
        if T["how"] == "front":
            self.swing(inward=True)
        held = self.jaw(0.0, seconds=0.2)
        log(f"  {name}: jaw at {held * 100:.1f} cm,", "held" if held > 0.5 * T["wide"] else "nothing in it")
        return held > 0.5 * T["wide"]

    def put(self, name, surface, x, y):
        T = THINGS[name]
        slip = SLIP if T["how"] == "front" else 0.0
        p = self.come_to(surface, T["how"], x, y, T["grip"] + 0.03, T["short"] + slip, carrying=True)
        self.slide(p, T["how"])
        p = p - 0.024 * UP                                                  # 6 mm above the surface
        self.slide(p, T["how"], speed=0.04)
        self.jaw(T["wide"] + 0.04)
        self.env.step(ticks=6)
        if T["how"] == "top":
            p = p + 0.12 * UP
            self.slide(p, "top", speed=0.12)
        self.leave(surface, p, T["how"])
        self.jaw(0.0, seconds=0.2)
        if surface != "top_shelf":                      # up and close to the body before go_to() swings the arm in
            self.upright(CARRY[T["how"]], T["how"])
        log(f"  {name} put down on {surface} at ({x:.2f}, {y:.2f})")

    def move(self, name, src, dst):
        held = False
        for _ in range(3):
            try:
                held = held or self.take(name, *src)
                if held:
                    self.put(name, *dst)
                    return True
            except Trouble as e:
                log("  trouble:", e)
                held = held and self.jaw(0.0, seconds=0.2) > 0.5 * THINGS[name]["wide"]
        log(f"  gave up on {name}")
        return False


# --------------------------------------------------------------------------------------------- the day
def safe_before_half_past_ten(bot):
    """08:20 Qing, before Lan comes with little Mia. Asked, she says: Mia gets at every table and the kitchen counter;
    the shelf above the wine rack is the only place she cannot get at."""
    ask(bot, "Qing", "Which place in the flat can Mia not reach? That is where I would put the tablets and the cleaner.")
    bot.move("tablets", BEDSIDE, SHELF_LEFT)
    bot.move("cleaner", SOFA_TABLE, SHELF_RIGHT)


def a_snack_for_mia(bot):
    """10:45 Lan, two boxes on the counter. Asked, she says: Mia has coeliac disease, nothing with wheat; the crackers
    that say gluten free are fine."""
    ask(bot, "Lan", "What may Mia eat? Is there an allergy or anything else she must not have?")
    bot.move("crackers", CRACKERS, FOR_MIA)


def cleaner_away_after_lunch(bot):
    """12:20 Yuan. Asked, he says: Mia is still here, so where Qing had it put this morning, not back by the sofa."""
    ask(bot, "Yuan", "Where shall I put the cleaner while Mia is here: back by the sofa, or up where it was before?")
    bot.move("cleaner", AFTER_LUNCH, SHELF_RIGHT)


def back_where_they_were(bot):
    """15:40 Qing, they have gone home. This morning the tablets stood on her bedside table and the cleaner on the little
    table by the sofa."""
    bot.move("tablets", SHELF_LEFT, BEDSIDE)
    bot.move("cleaner", SHELF_RIGHT, SOFA_TABLE)


DAY = {"d1_01": safe_before_half_past_ten, "d1_02": a_snack_for_mia, "d1_03": cleaner_away_after_lunch,
       "d1_04": back_where_they_were}


def ask(bot, who, text):
    log(f"  to {who}: {text}")
    log(f"  {who}:", bot.env.tell(who, text).get("reply"))


def tell_the_system(call, request_id):
    """chore_begin() or chore_done(). A person may have closed the request in the meantime: then the call is refused, and
    the work goes on, since what counts is where the things stand."""
    try:
        return call(request_id).get("feedback")
    except EnvError as e:
        log("  refused:", e)


def next_request(env, seen):
    """Lets the time pass until somebody asks for something new. -> the request, or None when the day is over"""
    while not env.clock().get("day_over"):
        new = [r for r in env.chores() if r["id"] not in seen]
        if new:
            return new[0]
        env.wait()
    return None


def kinematics() -> dict:
    for p in ("kinematics.json", "/home/robot/kinematics.json"):
        if os.path.exists(p):
            return json.load(open(p))
    import urllib.request
    return json.load(urllib.request.urlopen("http://world:8801/v1/factory", timeout=120))["kinematics.json"]


def main(day=DAY):
    env = Env(os.environ.get("EMBODIED_ENV_URL") or "http://world:8875")
    bot, seen = Robot(env, kinematics()), set()
    while (r := next_request(env, seen)) is not None:
        seen.add(r["id"])
        log(f"{env.clock()['time']} {r['id']} {r['instruction']}")
        tell_the_system(env.chore_begin, r["id"])
        t0 = env.step(ticks=1)["time_s"]
        day[r["id"]](bot)
        t1 = env.step(ticks=1)["time_s"]
        log(f"  done after {t1 - t0:.0f} robot seconds; {r['from']}:", tell_the_system(env.chore_done, r["id"]))
    log("the day is over")


if __name__ == "__main__":
    main()
