# Environments

One environment is one exam: one scene, several working days, packaged as a [Harbor](https://github.com/laude-institute/harbor) task. A package is small (about 150 KB) and holds no scene assets and no simulator code: those are in the prebuilt images it names.

| What | Where |
|---|---|
| The example | [examples/rdev3-mini-1d-nav](examples/rdev3-mini-1d-nav), in git |
| The exams | `rde-envs-v1.1.tgz`, unpacked into this folder by `setup.sh`; not in git |
| The images (`rde-world:v1.1`, `rde-render:v1`, `rde-agent:v1`) | `rde-images-v1.1.tar`, loaded by `setup.sh` (from the older `rde-images-v1.tar`, `setup.sh` builds `rde-world:v1.1` itself: [../images/world-v1.1](../images/world-v1.1)) |

Packages and images belong together: v1.1 packages run on `rde-world:v1.1`.

## The packages

`rdev3-<scene>-<days>d-<mode>`

| Part | Values |
|---|---|
| scene | `home` `office` `library` `hospital` `restaurant` `supermarket`, and `mini` |
| days | `10` for the exams. The same ten requests every day; things go back to their places overnight, the agent's own files and the people's memory stay |
| mode | `nav`: the agent is given `go_to()`, `move_eef()` and `localize()`. `motors`: motors and sensors only |

That makes 12 exams (six scenes, two modes). `mini` is a one-request exam cut from day 1 of the home scene, for a first try and for checking a machine or a model endpoint: `rdev3-mini-1d-*` and `rdev3-mini-10d-*`. Its scores do not count.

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
| `render` | Draws what the robot's colour cameras see (Blender, CPU) |

The harness calls the agent's model itself, the way Harbor runs it; nothing in the package converts between API formats. The model that plays the people is called from the `world` container, in OpenAI chat completions.

## Notes

- **The keys are public.** Anyone who has a package can read `tests/key` and `world/world.yaml`, the hidden rules included. Scores are only as honest as the people running the exams.
- **Network.** `task.toml` does not restrict the agent's network.
