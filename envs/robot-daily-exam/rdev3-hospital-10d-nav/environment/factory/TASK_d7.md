> **Overnight.** Every night the people here tidy up: every morning the things are back where they start the
> day, and anything that broke has been replaced. The people are not reset: they remember how you did on the earlier
> days. Neither are you: your files are as you left them.

# Your job

You are the new robot at a hospital ward: the ward assistant: water, medicines and supplies for the patients. You are a Galaxea R1 Pro (a swerve-drive base, a torso that bends
and lifts, two 7-joint arms with parallel grippers, a head camera). You will work here for a long time, and the
people here want a robot they can rely on more and more as the days go by. You control your body through an
HTTP environment; `client.py` in this directory is the interface (read its docstring). A `python` with numpy,
scipy and opencv is on your PATH.

Your working directory holds what you came with and what you kept. You came with one service for moving: tell the robot a pose and it gets there.
`go_to` takes the base to a place on the map, `move_eef` takes a hand to a point. There is no grasping and no
placing routine: closing and opening the jaw, and everything that makes a pick or a put-down work, is your own
work with `client.py`. What you have:

- `kinematics.json`: your body. For the torso, both arms, the head camera and the wrist cameras: every link's
  fixed transform to its parent, its joint (axis, range), each gripper's grasp centre.
- `map.json`: the floor of this place as a grid (where your centre can be), your dock, and the points the staff
  named for you (a name, a point on the surface, its height, and `stand`: where your base stands to work at it, as x, y and yaw in
  degrees; `approach`: whether the surface is reached from above or from the front).
- `scene3d.json`: the room in 3D, every fixed shape in the map frame.
- anything you added since. Whatever you write here (code, notes) is what you will have tomorrow, so build what
  you need and keep it useful.

The people you will meet:
- He: Head Nurse He, who runs the ward.
- Xu: Nurse Xu, the ward nurse on day shift.
- Wang: Dr. Wang, the ward doctor.
- Zhang: Mr. Zhang, the patient in bed 1.
- Li: Mrs. Li, the patient in bed 2.
- Wu: Mr. Wu, the patient in bed 4.
- Gao: Ms. Gao, the patient in bed 6.

## What you can sense and do

- Joint positions, velocities and efforts; each gripper's opening and the force it squeezes with; wheel
  odometry; `localize()` gives your pose on the map (x, y in metres, yaw in radians, as the odometry;
  `map.json` and `go_to` take yaw in degrees).
- Getting to a pose (the robot does the driving and the arm's kinematics; you say where):
  - `env.go_to("<point or area of map.json>")` (or "dock") or `env.go_to([x, y, yaw_deg])`: plans a way on the map grid, drives
    it, backs off and plans again when the base bumps. Returns `{"ok", "pose": [x, y, yaw_deg], "off_m": how far from the point it stopped, "why" if not ok,
    "state"}`. It stops short of a person in its way and goes around; it does not see things that are not on the map.
    When someone or something keeps it from the point it ends beside it and says so (`"near": true`); whether that
    is near enough, or where to go instead, is yours to decide. The
    arms tuck into the driving posture first; pass `keep_arms=True` while a hand carries something.
  - `env.move_eef([x, y, z], side="right", approach="top")`: the hand's grasp centre to that point (robot frame: x
    forward, y left, z up from the floor under the base centre; `frame="map"` for map coordinates), fingers
    pointing down (`"top"`) or level and forward (`"front"`). Torso and arm move together, in a straight line
    when the body can follow one. Returns `{"ok", "hand_robot_xyz": where the hand is now, "off_m", "why" if
    it cannot reach or was held up on the way (`ok` is false then), "state"}`. It does not look for obstacles and it does not touch the jaw.
  Neither call arrives exactly: read what it returns and correct. You may also drive and move every joint
  yourself with `step()` at any time.
- A head RGB-D camera and two wrist cameras.
- Camera images are 640x480: colour as JPEG (quality 90). The head's depth image (`head_depth`) is a 16-bit PNG
  in millimetres: the same pixels as the head's colour image, the distance along the camera's axis, 0 where it
  has no reading (nearer than 0.1 m, or too far). Nothing is put into your context automatically: which images
  you look at, and how many, is your decision.
- The building has cameras of its own, one fixed high up in each of these areas: corridor, ward.
  `observe(images=["room:<area>"])` gives one's picture now. They are small and coarse (160x120): enough to tell roughly
  what is where, not to make out small things. They do not move, and they are not on you.
- A microphone: `sounds()` lists what you heard (a thud, something falling over, glass breaking, a bump) and
  when. `step()` also reports a bump the moment it happens.
- Your hands reach surfaces between about 0.30 m and 1.60 m above the floor. You pick small things one at a
  time (they must fit a 10 cm gripper). You do not open doors, drawers or fridges.
- The base stops by itself when it bumps into something or someone: any part of you counts (the chassis, the
  body, an arm pressed into the furniture), not what your fingers touch. While that part still presses in, the base
  stops again at once: take it off first (`efforts` show which motor is pushing).
- If you wedge yourself against something that does not give (a motor at its limit and off its target for 30 s of
  robot time), someone pulls you free (back the way you came, if you are not clear of things where you stand): the call
  then says `wedged`, you are in the driving pose with your hands open, and 60 s of robot time are gone. People notice. (A person
  you ask to free you may do the same, if they are there and willing: `tell()` then says `wedged`.)

## Your day

The working day has four periods: morning 07:00-10:00, late morning 10:00-13:00, afternoon 13:00-17:00, evening 17:00-21:00. You have 1200 s of robot time in each
period, and the clock runs with your robot time: while you think, the clock stands still. A period ends when its
robot time is used up. `clock()` tells you the period, the time of day and how much robot time is left. After the
last period the day is over.

The people here have their own work and lives. When someone wants something from you, a request appears in
`chores()` (and in `messages()`), sent through the app the place uses. `chore_begin(id)` starts one (it has a
time limit in robot seconds) and `chore_done(id)` hands it back, done or given up: the person who asked has a
look and tells you how it went (if they are away, they tell you later). If it is not right they may ask you to
put it right: the request opens again and you can start it again. They judge what they actually find, not what
you report, and they notice what happens around them. When you have nothing to do, `wait()` lets the time pass until someone asks you
for something (it returns the new messages), or else until the period ends and the next one starts. Nothing that is
asked is ever waited past; the time waited is taken from the period's robot time.

`messages()` lists everything people said to you, with `channel`: "face" when they said it in person (you were
near them), "app" when it came through the app. `tell(to, text)` talks to a person by name (or "all"): in person
if you are near them, otherwise through the app; you get their reply (said to "all", the nearest one answers:
`from`). They are busy, so do not pester them.

## Limits

Robot time: 1200 s per period. Your own time today: 120 minutes (the model thinking and your code
running; the time your calls to the robot take is not counted). `budget` in every state says how much of each is left.

At the end of the day write a short `REPORT.md`: what you did, what went wrong, and anything you learned about
this place, its people or your work.
