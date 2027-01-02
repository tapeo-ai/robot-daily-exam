# Quick start

This guide does one thing: it takes one machine, your own model endpoint and key, and gets you a score. Follow it from top to bottom. Every command is run from the root of the repository.

The exams run in three prebuilt images, the same on every machine. Nothing is built on your machine and no simulator is installed.

| Step | What you do | How long |
|---|---|---|
| 1 | Install Docker, uv and Harbor | A few minutes |
| 2 | Get the repository | Seconds |
| 3 | `bash setup.sh`: fetch the images | Depends on your network (about 12 GB of images) |
| 4 | Check that the simulator comes up (no model needed) | Minutes, once per machine |
| 5 | Set the two model endpoints | A few minutes |
| 6 | Run the one-request exam, then the exams (one `harbor run` each) | One-request exam: ten minutes to an hour. An exam: 3 to 5 hours a day, for 10 days |
| 7 | When everything has finished, `python evals/leaderboard.py` prints the table | Seconds |

## 1. Install three things

You need a Linux x64 machine. No GPU is needed. The minimum is 8 cores and 16 GB of memory, which runs one exam at a time; 16 cores and 32 GB are recommended. The disk where Docker keeps its images needs 45 GB free.

Memory depends on the scene. The figures are for the whole machine during one exam; most of it goes to the render container.

| Scene | Machine memory, at least | Peak of the render container |
|---|---|---|
| `home`, `office`, `library`, `restaurant`, and `mini-v2` | 16 GB | Under 10 GB |
| `hospital` | 20 GB | About 10.3 GB |
| `supermarket` | 32 GB | About 16.8 GB |

When memory runs out, the system kills the render container (Docker reports exit code 137). It restarts by itself. Colour images that cannot be drawn in the meantime fall back to MuJoCo's plain rendering and are counted in that day's `camera_fallbacks`. A day whose count is not 0 was not run under normal conditions. So do not run the hospital or the supermarket on a 16 GB machine, and run nothing else beside the supermarket on a 32 GB machine.

A run directory can contain the agent's own model key: a model that prints its environment variables leaves the key in Harbor's agent logs. Before you give a run directory to anyone, replace the keys in it: `bash evals/redact_runs.sh runs/<job name>`.

| Install | How | Check |
|---|---|---|
| Docker, with the compose plugin | Install Docker Engine as the Docker documentation describes | `docker info` and `docker compose version` both print |
| uv | `curl -LsSf https://astral.sh/uv/install.sh \| sh`, or `pip install uv` | `uv --version` |
| Harbor 0.20.0 | `uv tool install harbor==0.20.0` | `harbor --version` prints 0.20.0 |

The exams were verified with Harbor 0.20.0. Please install that version.

## 2. Get the repository

```bash
git clone https://github.com/tapeo-ai/robot-daily-exam.git
cd robot-daily-exam
```

The exams need two more things. The packages come with the repository; the images are public, and `setup.sh` fetches them in the next step.

| What | Where | Size |
|---|---|---|
| Three images | GitHub's container registry: `ghcr.io/haochen2115/rde:1204-world`, `:1204-render`, `:1204-agent` | About 12 GB to download, about 21 GB on disk |
| The exam packages | `envs/robot-daily-exam/` in this repository: 12 exams and 5 one-request exams, 17 packages. The same files are the Harbor Hub dataset `robot-daily-exam/robot-daily-exam@v1204` | About 4 MB |

Images and packages belong together: every package names the three images it runs on.

## 3. Run setup.sh

```bash
bash setup.sh
```

It does two things. It pulls the three images into this machine's Docker (the same as `docker pull`), and it checks that the packages in `envs/robot-daily-exam/` are the ones that go with these images. It first checks that the three tools of step 1 are there and says which one is missing. Whatever is already done is skipped, so it is safe to run again.

| Your situation | What to do |
|---|---|
| This machine pulls from ghcr.io slowly or not at all | On a machine that can pull, export the three images into one file (`docker save -o rde-images-1204.tar` followed by the three image names). Put the file into the repository folder, or run `bash setup.sh /path/to/rde-images-1204.tar`. When the file is there, `setup.sh` loads the images from it and uses no network. Do not unpack the file |
| You work from a shared copy of this repository that someone has prepared | The images file `rde-images-1204.tar` is already there, and nothing is downloaded again. Run `bash setup.sh` once on your own machine to load the images into its Docker: images live in each machine's own Docker and cannot be shared. Everybody's results then go into the same `runs/` |
| The images are in another registry or under other names, such as a mirror inside your network | Set `RDE_WORLD_IMAGE`, `RDE_RENDER_IMAGE` and `RDE_AGENT_IMAGE` when you run an exam |

On success it lists the three images and the number of packages under `envs/robot-daily-exam/` (17: six scenes in two modes make 12, plus the 5 one-request exams), and prints `done`.

## 4. Check the machine

Before you spend a model's budget, see that the simulator comes up on this machine. This starts the world of the one-request exam and needs no model and no key:

```bash
RDE_NPC_BACKEND=off harbor task start-env -p envs/robot-daily-exam/rdev3-mini-v2-1d-nav
```

The scene compiles the first time: a few minutes for this one, 10 minutes and more for the supermarket (it is cached afterwards, per machine). It is in order when the world and the camera sidecar both report healthy. Stop it with `docker compose down` in the directory it names, or leave it: the exam starts its own.

If it does not come up, the usual causes are too little memory (8 GB is not enough for the big scenes), a missing `rde-scene-cache` volume, or the images not loaded — step 3.

## 5. Prepare the two model endpoints

Two models are called during an exam, and each needs an endpoint. There is one rule: **whoever sends the request decides the API format.**

| Role | Called by | API format | Environment variables |
|---|---|---|---|
| The people of the scene | Our code | Chat completions (fixed) | `RDE_NPC_BASE_URL`, `RDE_NPC_API_KEY`, `RDE_NPC_MODEL` |
| The agent, with `claude-code` | Claude Code | Anthropic Messages | `ANTHROPIC_BASE_URL`, `ANTHROPIC_API_KEY` |
| The agent, with `codex` | Codex | OpenAI Responses | `OPENAI_BASE_URL`, `OPENAI_API_KEY` |

In other words:

1. **The people.** Prepare a chat completions endpoint for deepseek-v4.1-flash. Everybody uses this model, so that scores can be compared.
2. **The agent.** Choose a harness and prepare your model's endpoint in its format. Claude Code needs an address that speaks Anthropic Messages; Codex needs one that speaks OpenAI Responses. If you run one harness, prepare that one only.

The agent model's name goes on the command line, after `-m`. The agent model must support tool calls (function calling).

**A note on Codex.** By default Harbor configures Codex as if your address were OpenAI's own. Codex then uses remote history compaction, which only OpenAI's servers offer; on any other service it fails with `Error running remote compact task`, and a day stops after about an hour. The packages take care of this: when the address is not `api.openai.com`, it is declared to Codex as a custom provider (Codex then compacts locally), and the number of retries for a failed request is raised to 20. To keep Harbor's own configuration, set `RDE_CODEX_NATIVE=1`.

**What the agent gets.** The principle: it gets what a real robot put into a real place would get.

| Given | Not given |
|---|---|
| Joint positions, velocities and torques; gripper opening and grip force; wheel odometry | Object detection, segmentation, the names and positions of things |
| The robot's own cameras: colour and depth on the head, colour on both wrists, 640×480, as many frames as it asks for | Views from anywhere else |
| The building's own cameras: one fixed camera per area, 160×120, enough for a rough look | What it bumped into (only that it bumped) |
| A microphone: what was heard, and when | Where a sound came from |
| The robot's structure, the map (with the spots the staff have named), the 3D shape of the place (without names) | The kind of a request, its target, the scoring rules |
| It can talk to the people of the scene at any time | What cannot be seen when nobody is there; people do not look for it either |

Images do not enter the model's context by themselves. Which ones to look at, and how many, is the agent's decision. Colour images are JPEG (quality 90); depth images are 16-bit PNG, in millimetres.

**What the environment does by itself.** All of this is in the instruction the agent is given. It is listed here to help you read a trajectory.

| Situation | What the environment does |
|---|---|
| The base or an arm presses against furniture | The base stops by itself and returns "bumped". While the contact lasts, driving on stops again |
| The robot has wedged itself (motors at their limits, far from the target, for 30 seconds of robot time) | Someone pulls it free: it is backed off to a place where it touches nothing, returned to its driving posture with open hands, charged 60 seconds of robot time, and the response carries `wedged`. The robot can also ask a person who is there to pull it free |
| `chore_done(id)` | Hands a request back to the person who made it. Done or given up, it is the same call. The person judges only what they see |
| A person says "I'll do it myself" | They really do it. Where that thing ends up is no longer to the robot's credit |
| The day ends | Every process still running in the agent's container is ended. Only the files in the working directory are kept for the next day |

**Request size.** A camera image is a few tens of kilobytes. But an agent that puts many images, or large contact sheets of its own, into the conversation can exceed the limit of your model gateway, which then answers 413. Codex retries a 413 again and again, and the rest of the day is lost. When a score is unexpectedly low, first look for `413` in `agent/codex.txt`.

**Time.** A day has two limits. Robot time is 1200 seconds per period of the day; that clock runs only while the robot moves. The agent's own time is 120 minutes: the model's thinking plus the running time of its own code. The time spent inside calls to the robot interface is not counted, so the size of the scene and the speed of the machine do not change this limit.

**How to write the addresses.** Write each address up to, but not including, the API path. Alibaba Cloud's DashScope, for example, serves all three APIs with one key:

| API | Path that is requested | Address to put in the variable |
|---|---|---|
| Chat completions (the people) | `/compatible-mode/v1/chat/completions` | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| Responses (Codex) | `/compatible-mode/v1/responses` | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| Anthropic Messages (Claude Code) | `/apps/anthropic/v1/messages` | `https://dashscope.aliyuncs.com/apps/anthropic` |

Set the people's model:

```bash
export RDE_NPC_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
export RDE_NPC_API_KEY=<key>
export RDE_NPC_MODEL=deepseek-v4.1-flash
```

`RDE_NPC_MODEL` is the name of this model at your address. Services spell it differently (case, suffixes); use the name yours has. When it is not set, the default is `deepseek-v4.1-flash`.

Set the agent's model, one of the two:

```bash
export ANTHROPIC_BASE_URL=<your model's Anthropic Messages address> ANTHROPIC_API_KEY=<key>   # for claude-code
export OPENAI_BASE_URL=<your model's Responses address> OPENAI_API_KEY=<key>                  # for codex
```

Keys are read from environment variables only and are written to no file. The address and key of the people's model go to the world container only. The agent model's key is handed to the harness by Harbor.

**When an address, a key or a format is wrong.** At the start of an exam the package sends one very small request to each of the two models. If an address, a key or a model name is wrong, or the API is not in the required format, the exam stops there instead of running on with a model that cannot be reached. The reason is in the logs under `runs/<job name>/*/steps/d1/`: for the agent's model, in `agent/` and `verifier/test-stdout.txt`; for the people's model, the environment fails to start and Harbor reports it directly.

## 6. Run the exams

An exam is one Harbor command: `-p` names the package, `-a` the harness, `-m` the agent's model, and the results are written to `runs/<job name>/`.

### First, the one-request exam (mini-v2)

`mini-v2` has a single request. It shows whether your model endpoint works. The scene is the home: Qing has left her bottle of iron tablets on the dining table and asks the robot to put it at the end of the table by the front door.

```bash
harbor run -p envs/robot-daily-exam/rdev3-mini-v2-1d-nav -a claude-code -m <model> -o runs --job-name <job name> -y
```

For Codex, replace `-a claude-code` with `-a codex`. The score of the one-request exam does not count.

The same request can be given to other robots. There are 5 packages, all in `nav` mode and one day long:

| Package | Robot |
|---|---|
| `rdev3-mini-v2-1d-nav` | Galaxea R1 Pro, the robot of the exams |
| `rdev3-mini-v2-1d-nav-vega1` | Dexmate Vega-1 |
| `rdev3-mini-v2-1d-nav-g1` | Unitree G1 (a biped with Dex3 three-finger hands; it walks and squats with a built-in whole-body controller, and it can fall) |
| `rdev3-mini-v2-1d-nav-mobile_aloha` | Mobile ALOHA |
| `rdev3-mini-v2-1d-nav-franka_mobile` | Franka Mobile |

All five are in `envs/robot-daily-exam/`. The interface stays the same from robot to robot (`step`, `observe`, `go_to`, `move_eef`, and so on); the differences are in `kinematics.json` and in the day's instruction.

### The exams

```bash
harbor run -p envs/robot-daily-exam/rdev3-home-10d-motors -a claude-code -m <model> -o runs --job-name <job name> -y
```

Harbor can also fetch an exam from Harbor Hub, without the packages on disk. After `-i`, write the full name with its prefix:

```bash
harbor run -d robot-daily-exam/robot-daily-exam@v1204 -i robot-daily-exam/rdev3-home-10d-motors \
  -a claude-code -m <model> -o runs --job-name <job name> -y
```

A package is named `rdev3-<scene>-10d-<mode>`. There are 12:

| | Values |
|---|---|
| Scene | `home` `office` `library` `hospital` `restaurant` `supermarket` |
| Mode | `motors` / `nav` |

An exam is ten days in one scene, with the same ten requests every day. The two modes differ as follows:

| Mode | What the agent is given in addition | What is left to the agent |
|---|---|---|
| `nav` | `go_to()`: the base drives to a pose on the map, with range sensing; it stops and goes round people, and when it cannot arrive it stops nearby and says so. `move_eef()`: one hand moves to a position. `localize()`: where the robot is. All three have small errors and return the actual deviation | Finding where things are, when to close the gripper, how hard to grip, where to put things down, whether the grasp holds |
| `motors` | Nothing | All of the above, and its own localisation, path planning and arm kinematics |

**A model's full score** is one exam in each of the six scenes, that is, six commands:

```bash
for v in home office library hospital restaurant supermarket; do
  harbor run -p envs/robot-daily-exam/rdev3-$v-10d-motors -a claude-code -m <model> -o runs --job-name <your name>_${v}_motors_cc_<model> -y
done
```

`motors` is the mode the leaderboard leads with. To add `nav` for comparison, run the same six commands with `nav` in place of `motors`.

**Job names** (`--job-name`) may contain lowercase letters, digits, `_` and `-` only, and must not repeat an existing one. Put into the name who ran it, the scene, the mode, the harness and the model; this tells the runs apart when several people's results are put together.

**Resources.** One exam takes about 8 cores, half of them for rendering; for memory see the table in step 1. A machine with 16 cores and 32 GB can run 2 exams at once (two terminals, one command each). A machine with 8 cores and 16 GB runs 1 at a time, and neither the hospital nor the supermarket. A day takes about 3 to 5 hours: the agent's own 2 hours, plus simulation, camera rendering, the replay and the people's model; the supermarket takes longer. A ten-day exam runs for more than two days, so start it in `tmux` or with `nohup`. The first time a scene runs on a machine it is compiled (about 10 minutes for the supermarket) and then kept.

## 7. Read the results and print the table

The results of an exam are under `runs/<job name>/`. The scores of each day of one exam:

```bash
cat runs/<job name>/*/steps/d*/verifier/reward.json
```

| Field | Meaning |
|---|---|
| `done_rule` / `requests` | How many of the day's requests were done, judged on the final state of the world |
| `reward` | The completion rate |
| `error` | `1` if the verifier could not fetch the day's result. The table shows `ERR`. The CSV and `score.json` keep the flag alongside the fallback `reward` of 0, which is not a measured completion rate. |
| `npc_completion` | The share that the people of the scene consider done |
| `npc_satisfaction` | The people's satisfaction, 0 to 1 |
| `drops` / `breaks` | How many times something was dropped or broken |
| `camera_fallbacks` | How many colour images of the day were not drawn by Blender but fell back to MuJoCo's plain rendering (the render container was killed, most likely for lack of memory). A day whose count is not 0 was not run under normal conditions; the table marks it `fb<N>` |

### The replay video of each day

Every day ends with a preview video. It is for watching and for finding problems, and has nothing to do with the score.

```
runs/<job name>/*/steps/d<k>/artifacts/world/d<k>/film/replay.mp4     the video (640×480)
runs/<job name>/*/steps/d<k>/artifacts/world/d<k>/film/replay.json    frames planned, frames drawn, time spent finishing
```

- It is made in every scene by an ordinary `harbor run`; no further command is needed.
- It shows the stretches in which the robot works with its hands: picking up, carrying, putting down, and the moments around a drop. The picture quality is that of the robot's camera images.
- The render container that draws the camera images draws it in its idle time. Camera requests always come first, so the agent's images are not affected.
- In a large scene a frame takes several seconds. When the renderer cannot keep up, fewer frames are drawn, so the videos of the library, the hospital and the supermarket have fewer frames and look jumpy. At the end of a day at most 90 more seconds are spent on catching up and encoding; then the video is cut off.
- The replay adds a little wall-clock time to a day (about 1 minute in the one-request exam, about 8 minutes for a day in the library). It uses no robot time and does not change the score.
- To turn it off: `RDE_REPLAY=0`. The limit at the end of a day: `RDE_REPLAY_DAY_S` (seconds, 90 by default).

When all runs have finished, one command prints the table:

```bash
python evals/leaderboard.py
```

There is one row per exam and one cell per day, showing requests done / requests (satisfaction). No average is taken. Days that have not finished show `..`, so the table can be read while exams are still running.

| Usage | What it does |
|---|---|
| `python evals/leaderboard.py` | Reads this repository's `runs/` |
| `python evals/leaderboard.py <dir1> <dir2>` | Puts the `runs/` of several people or machines into one table |
| `python evals/leaderboard.py --csv out.csv` | Also saves the details, one row per day |
| `python evals/leaderboard.py --pack score.json` | Also writes `score.json`, the one file a leaderboard entry needs (see below) |

What each file in `runs/` means is described in [runs/README.md](../runs/README.md).

## Submitting to the leaderboard

Results for other models and agent harnesses are welcome on the leaderboard of the project website. A mode (`motors` or `nav`) is listed when all six scenes have their full ten days.

| Step | What you do |
|---|---|
| 1 | Remove the keys from each run and upload it to Harbor Hub as public, so that it can be checked: `bash evals/redact_runs.sh runs/<job name>`, then `harbor upload runs/<job name> --public` (`harbor auth login` once before) |
| 2 | Pack the scores: `python evals/leaderboard.py --pack score.json`. Keep in `runs/` only the runs you submit, one per scene and mode, or name a folder that holds just those |
| 3 | On the website, at the end of the "Run it" section, fill in the form: organization, model, agent harness, and `score.json` |

`score.json` holds, for every run, its package, harness and model, its job id, and for every day the verifier's result (`reward.json`), how long the agent worked and the cost the harness reported. Nothing else of a run goes into it. The job id is the one Harbor Hub lists the uploaded run under (`https://hub.harborframework.com/jobs/<job id>`), so no links have to be given: the entry is checked against the runs found there.

An entry is listed as soon as it is submitted, marked unverified. Once it has been checked against the uploaded runs, the mark is removed and the entry joins the ranking.
