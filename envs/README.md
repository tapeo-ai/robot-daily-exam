# Environments

One environment is one exam: one scene, several days, packaged as a [Harbor](https://github.com/laude-institute/harbor) task. A package is small (about 200 KB of text) and holds no scene assets and no simulator code: those are in the prebuilt images it names.

| What | Where |
|---|---|
| The exams | [robot-daily-exam/](robot-daily-exam/) in this folder: the 17 packages of release `1204`. The same files are the Harbor Hub dataset [`robot-daily-exam/robot-daily-exam@v1204`](https://hub.harborframework.com/datasets/robot-daily-exam/robot-daily-exam) and the Hugging Face dataset [`robot-daily-exam/robot-daily-exam`](https://huggingface.co/datasets/robot-daily-exam/robot-daily-exam) |
| Contributions to 2.0 | [contrib/](contrib/): candidates for the next release, one folder each. See [contrib/README.md](contrib/README.md) |
| The images | `ghcr.io/haochen2115/rde:1204-world`, `:1204-render`, `:1204-agent`, pulled by `setup.sh` |

Packages and images belong together: a package names the three images it runs on.

## The packages

`rdev3-<scene>-<days>d-<mode>[-<robot>]`, 17 packages

| Part | Values |
|---|---|
| scene | `home` `office` `library` `hospital` `restaurant` `supermarket`, and `mini-v2` |
| days | `10` for the exams (`1` for `mini-v2`). The same ten requests every day; things go back to their places overnight, the agent's own files and the people's memory stay |
| mode | `nav`: the agent is given `go_to()`, `move_eef()` and `localize()`. `motors`: motors and sensors only. Neither has an object detector: the agent finds things with the robot's own cameras |
| robot | none: the Galaxea R1 Pro, the robot of every exam. `vega1`, `g1`, `mobile_aloha`, `franka_mobile`: the same one-request exam on another robot |

That makes 12 exams (six scenes, two modes). The other 5 packages are `mini-v2`, a one-request, one-day exam in the home scene (carry the iron-tablet bottle to the end of the dining table by the front door), in `nav` mode, once per robot. It is for a first try and for checking a machine or a model endpoint. Its scores do not count.

| Package | Robot |
|---|---|
| `rdev3-mini-v2-1d-nav` | Galaxea R1 Pro |
| `rdev3-mini-v2-1d-nav-vega1` | Dexmate Vega-1 |
| `rdev3-mini-v2-1d-nav-g1` | Unitree G1 with Dex3 hands (a biped: it walks and squats with a built-in whole-body controller, and it can fall) |
| `rdev3-mini-v2-1d-nav-mobile_aloha` | Mobile ALOHA |
| `rdev3-mini-v2-1d-nav-franka_mobile` | Franka Mobile |

The robot API is the same on every robot. What differs (joint names, gripper range, cameras, whether the base can move sideways) is in `kinematics.json` and in the day's instruction.

## What a package holds

```
<package>/
  task.toml                 Harbor metadata: name, days, time limits, task version, one [[steps]] entry per day
  instruction.md            what the agent is told on day 1
  environment/
    Dockerfile              the agent's container (main): the agent image plus this exam's files
    docker-compose.yaml     the other containers: world, render (merged onto Harbor's own compose file)
    factory/                what the robot starts with: client.py (the robot API; in nav mode it also has go_to,
                            move_eef and localize); TASK_d<k>.md is the instruction for day k
    check/                  one small call to the agent's model before the harness starts: a wrong address, key,
                            model name or API format stops the exam there
    world/world.yaml        the scene's configuration: people, items, requests, hidden rules, scoring.
                            Mounted into the world container only. The agent never sees it
    render/stage.json       what the render container loads: scene, robot, people, items
  steps/d<k>/               one step per day
    instruction.md          the instruction for day k
    workdir/setup.sh        puts the day's files into the agent's working directory
    tests/test.sh           fetches the day's score from the world container and writes the reward
    tests/key               the key test.sh uses to ask for the score
```

## The containers

| Container | What it is |
|---|---|
| `main` | The agent's computer: the harness (Claude Code or Codex), the robot client, the working directory |
| `world` | The simulator: physics, the people, scoring. The hidden rules exist only here. The agent reaches it only through the robot API |
| `render` | Draws what the robot's colour cameras see (Blender, CPU) and, in its idle time, the day's replay video |

The harness calls the agent's model itself, the way Harbor runs it; nothing in the package converts between API formats. The model that plays the people is called from the `world` container, in OpenAI chat completions.

## Notes

- **The keys are public.** Anyone who has a package can read `tests/key` and `world/world.yaml`, the hidden rules included. Scores are only as honest as the people running the exams.
- **Network.** `task.toml` does not restrict the agent's network.
