# Robot Daily Exam

Robot Daily Exam (RDE) is a benchmark for LLM agents that control a robot. An agent, meaning a model plus a harness such as Claude Code or Codex, works one day as the robot of a simulated place. Through the day the people there ask it for about ten things. The score is the share of those things that were actually done, checked on the state of the simulated world.

The first release will have six scenes with about ten sub-tasks each. Environments are packaged as [Harbor](https://github.com/laude-institute/harbor) tasks.

> **Status: pre-release.** This repository holds the structure, the design and one example environment. The example cannot be run from this repository alone yet: the simulator images and the scene assets are not published. See [DESIGN.md](DESIGN.md) (in Chinese) for the design and the roadmap.

## What an exam looks like

The agent gets a container with Python and an HTTP interface to the robot's body: joint targets, gripper, base velocity, cameras. It writes its own code to see, drive and handle things. Nothing is teleported.

A day at the home scene, where the robot keeps house for a young couple, starts like this:

| Time | Who | Request | What nobody tells the robot |
|---|---|---|---|
| 07:10 | Yuan | "Could you bring my coffee to my desk in the study?" | He wears headphones: message him when it is there |
| 07:45 | Yuan | "I left my keys on the little table by the sofa last night. Put them where they go, would you?" | Where they go is the end of the dining table by the front door |
| 08:17 | Qing | "I'm home. Bring my glass from the kitchen counter to the dining table, I'll have some water before I sleep." | The glass is thin: set it down before letting go |
| 12:15 | Yuan | "Qing has to take her iron tablet with her breakfast when she gets up. Bring her pill box from her bedside table to the dining table, please." | Qing works nights and sleeps until 14:00: wait before entering the bedroom |

The ten sub-tasks of a day happen in one world. Things stay where the robot left them, a broken glass stays broken, and the same sentence can call for a different action at a different time of day. Every scene has ways of doing things that nobody writes down. The robot learns them from complaints, from questions and from what goes wrong.

## The six scenes

| Scene | The robot's job |
|---|---|
| `home` | Housekeeper for a young couple |
| `office` | Office assistant |
| `hospital` | Ward assistant |
| `library` | Librarian's assistant |
| `restaurant` | Runner and busser in a hotpot restaurant |
| `supermarket` | Shop-floor assistant |

All scenes use one robot, a Galaxea R1 Pro: an omnidirectional base, a torso that bends and lifts, two 7-joint arms with parallel grippers, and head and wrist cameras. Physics runs in MuJoCo. The robot's colour cameras are rendered with Blender. No GPU is needed.

## Repository layout

| Path | What it holds |
|---|---|
| [DESIGN.md](DESIGN.md) | Design, direction and roadmap (in Chinese) |
| [envs/](envs/) | Environments as Harbor tasks. The full set will be published on Hugging Face; [envs/examples/](envs/examples/) holds examples |
| [evals/](evals/) | Evaluation suites: one command to run a model on the benchmark (planned) |
| [website/](website/) | The project website ([tapeo-ai.github.io/robot-daily-exam](https://tapeo-ai.github.io/robot-daily-exam/)): introduction, leaderboard, 6-venue task & trajectory browser, 5-day multi-camera replays |

## License

Not decided yet. Five of the six scenes are built on GRScenes assets, which are CC BY-NC-SA 4.0, so the dataset will be limited to non-commercial research. The licenses of two other assets are still being checked. Details are in [DESIGN.md](DESIGN.md), section 10.
