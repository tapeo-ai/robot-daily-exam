# Environments

One environment is one exam: one scene, several working days, packaged as a [Harbor](https://github.com/laude-institute/harbor) task. A package is small (about 150 KB) and holds no scene assets and no simulator code: those are in the prebuilt images it names.

| What | Where |
|---|---|
| The example | [examples/rdev3-mini-1d-nav](examples/rdev3-mini-1d-nav), in git |
| The exams | `rde-envs-v2.tgz`, unpacked into this folder by `setup.sh`; not in git |
| The images (`rde-world:v2`, `rde-render:v2`, `rde-agent:v2`) | `rde-images-v2.tar`, loaded by `setup.sh` |

Packages and images belong together: the v2 packages run on the v2 images file.

## The packages

`rdev3-<scene>-<days>d-<mode>[-<robot>]`

| Part | Values |
|---|---|
| scene | `home` `office` `library` `hospital` `restaurant` `supermarket`, and `mini` |
| days | `10` for the exams (`1` for `mini`). The same ten requests every day; things go back to their places overnight, the agent's own files and the people's memory stay |
| mode | `nav`: the agent is given `go_to()`, `move_eef()` and `localize()`. `motors`: motors and sensors only |
| robot | none: the Galaxea R1 Pro, the robot of every exam. `vega1`, `g1`, `mobile_aloha`, `franka_mobile`: the same one-request exam on another robot |

That makes 12 exams (six scenes, two modes). The other 11 packages are one-request, one-day exams, for a first try and for checking a machine or a model endpoint. Their scores do not count.

| Package | What it is |
|---|---|
| `rdev3-mini-1d-nav`, `rdev3-mini-1d-motors` | `mini`: one request cut from day 1 of the home scene (put the gum back where it goes), on the R1 Pro |
| `rdev3-mini-v2-1d-nav` | `mini-v2`: a second one-request exam in the same home (carry the iron-tablet bottle from one end of the dining table to the other), on the R1 Pro |
| `rdev3-mini-1d-nav-<robot>`, `rdev3-mini-v2-1d-nav-<robot>` | Both, on each of the four other robots: Dexmate Vega-1, Unitree G1 with Dex3 hands (a biped; in nav mode it walks and squats with a built-in whole-body controller, and it can fall), Mobile ALOHA, Franka Mobile |

The robot API is the same on every robot. What differs (joint names, gripper range, cameras, whether the base can move sideways) is in `kinematics.json` and in the day's instruction. The ground-truth robot solves `mini-v2` on all five robots; it solves `mini` on the R1 Pro, Mobile ALOHA and Franka Mobile, and not on Vega-1 and G1.

## What a package holds

```
<package>/
  task.toml                 Harbor metadata: name, days, time limits, task version, one [[steps]] entry per day
  instruction.md            what the agent is told on day 1
  environment/
    Dockerfile              the agent's container (main): the rde-agent image plus this exam's files
    docker-compose.yaml     the other containers: world, render (merged onto Harbor's own compose file)
    factory/                what the robot starts with: client.py (the robot API; in nav mode it also has go_to,
                            move_eef and localize); TASK_d<k>.md is the instruction for day k
    check/                  one small call to the agent's model before the harness starts: a wrong address, key,
                            model name or API format stops the exam there
    world/world.yaml        the scene's configuration: people, items, requests, hidden rules, scoring.
                            Mounted into the world container only. The agent never sees it
    render/stage.json       what the render container loads: scene, robot, people, items
  KIT                       the mode, as the engine names it
  steps/d<k>/               one step per day
    solution/solve.sh       the ground-truth robot's entry (harbor -a oracle)
    instruction.md          the instruction for day k
    workdir/setup.sh        puts the day's files into the agent's working directory
    tests/test.sh           fetches the day's score from the world container and writes the reward
    tests/key               the key test.sh uses to ask for the score
```

## The containers

| Container | What it is |
|---|---|
| `main` | The agent's computer: the harness (Claude Code or Codex), the robot client, the working directory |
| `world` | The simulator: physics, the people, scoring, the ground-truth robot. The hidden rules exist only here. The agent reaches it only through the robot API |
| `render` | Draws what the robot's colour cameras see (Blender, CPU) and, in its idle time, the day's replay video |

The harness calls the agent's model itself, the way Harbor runs it; nothing in the package converts between API formats. The model that plays the people is called from the `world` container, in OpenAI chat completions.

## Notes

- **The keys are public.** Anyone who has a package can read `tests/key` and `world/world.yaml`, the hidden rules included. Scores are only as honest as the people running the exams.
- **Network.** `task.toml` does not restrict the agent's network.
