# Environments

One environment is one exam: one scene, one working day (or several), packaged as a [Harbor](https://github.com/laude-institute/harbor) task. A package is small (the example is about 150 KB) and holds no scene assets. It names the simulator images and the assets it needs.

| What | Where |
|---|---|
| Example packages | [examples/](examples/) in this repository |
| The full task set | Hugging Face (planned, not published yet) |
| Scene, robot and human assets | Hugging Face, in a repository of their own (planned) |
| Simulator images (`world`, `render`) | A public container registry (planned) |

## What a package holds

```
<task>/
  task.toml                 Harbor metadata: name, days, time limits, task version, one [[steps]] entry per day
  instruction.md            what the agent is told on day 1
  environment/
    Dockerfile              the agent's container (main): Python, the harness, the robot client
    docker-compose.yaml     the other containers: world, render, llm (merged onto Harbor's own compose file)
    factory/                what the robot starts with: client.py (the robot API) and, depending on the kit,
                            ready-made software; TASK_d<k>.md is the instruction for day k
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
| `main` | The agent's computer: the harness, the robot client, the working directory `/home/robot` |
| `world` | The simulator: physics, the people, scoring. The hidden rules exist only here. The agent reaches it only through the robot API |
| `render` | Draws what the robot's colour cameras see |
| `llm` | Optional. Lets a harness that speaks the Anthropic API use a model behind an OpenAI-compatible API |

## The example: `examples/venue-home-d1`

Day 1 of the home scene, in the team's earlier format: five requests, seven hidden rules, and the robot comes with ready-made software for driving, finding, picking and placing (`r1bot.py`). The first release will use a later version of this day with ten requests; see [DESIGN.md](../DESIGN.md), section 3.2.

It is a copy of a package generated in the team's working repository, with one change: the verifier key was replaced by a new random one, in `steps/d1/tests/key` and in `environment/docker-compose.yaml`.

What was checked on this copy:
- Harbor 0.20.0 loads it: task `onthejob/venue-home-d1`, schema 1.3, one step `d1`.
- `docker-compose.yaml` is valid when merged onto a base file that defines `main`; it adds `world`, `render` and `llm`.

**It has not been run from this repository.** Running it needs things that are not public yet:

| Needed | How the package refers to it |
|---|---|
| The world image | `OTJ_WORLD_IMAGE`, default `onthejob-world:v0` |
| The render image | `OTJ_RENDER_IMAGE`, default `onthejob-render:v0` |
| The assets | `OTJ_VENUE_ASSETS` and `OTJ_DRAWN_ASSETS`, directories mounted read-only |
| A model for the people (the NPC) | `OTJ_NPC_BACKEND`, `OTJ_NPC_BASE_URL`, `OTJ_NPC_MODEL`, `OTJ_NPC_API_KEY` |
| A model for the agent | Harbor's `-a <harness> -m <model>` |

With those in place a package is run with Harbor 0.20.0. The team's scripts wrap this command and pass the agent's keys with `--ae KEY=VALUE`:

```bash
harbor run -p envs/examples/venue-home-d1 -a <harness> -m <model> -o jobs --job-name <name> -y
```

Notes on this package:
- **The key is public.** Anyone can read `tests/key` here, so this copy is for reading and for trying things out, not for scores that count. The evaluation scripts will generate a fresh key for every run.
- **Old names.** `onthejob` and the `OTJ_` prefix are the engine's earlier working name. They will be renamed before the first release.
- **Mirrors.** The `Dockerfile` uses package mirrors in mainland China by default (build arguments `APT_MIRROR`, `PIP_INDEX`, `NPM_REGISTRY`).
- **Network.** `task.toml` does not restrict the agent's network. Scores that count will be run with the network limited to the model's API.
