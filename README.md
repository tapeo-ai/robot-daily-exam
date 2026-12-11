<p align="center">
  <img src=".github/brand/banner-light.svg#gh-light-mode-only" width="880" alt="Robot Daily Exam: Benchmarking Self-Improving Robot-Use Agents in Daily Work">
  <img src=".github/brand/banner-dark.svg#gh-dark-mode-only" width="880" alt="Robot Daily Exam: Benchmarking Self-Improving Robot-Use Agents in Daily Work">
</p>

<p align="center">
  <a href="https://arxiv.org/abs/2612.15352"><img height="24" alt="Paper on arXiv" src="https://img.shields.io/badge/Paper-arXiv%3A2612.15352-b31b1b?logo=arxiv&logoColor=white"></a>
  <a href="https://robot-daily-exam.com"><img height="24" alt="Website" src="https://img.shields.io/badge/Website-robot--daily--exam.com-2f6feb?logo=googlechrome&logoColor=white"></a>
  <a href="https://hub.harborframework.com/datasets/robot-daily-exam/robot-daily-exam"><img height="24" alt="Tasks on Harbor Hub" src="https://img.shields.io/badge/Tasks-Harbor%20Hub-d1432a"></a>
  <a href="https://huggingface.co/datasets/robot-daily-exam/robot-daily-exam"><img height="24" alt="Dataset on Hugging Face" src="https://img.shields.io/badge/Dataset-Hugging%20Face-ffb000?logo=huggingface&logoColor=white"></a>
  <a href="https://github.com/users/haochen2115/packages/container/package/rde"><img height="24" alt="Images on ghcr.io" src="https://img.shields.io/badge/Images-ghcr.io-6e40c9?logo=docker&logoColor=white"></a>
  <a href="evals/README.md"><img height="24" alt="Quick start" src="https://img.shields.io/badge/Quick%20start-evals%2FREADME-2da44e"></a>
  <a href="LICENSE"><img height="24" alt="License: MIT" src="https://img.shields.io/badge/License-MIT-0969da"></a>
</p>

Robot Daily Exam (RDE) is a benchmark for LLM agents that control a robot. An agent, meaning a model plus a harness such as Claude Code or Codex, works one day as the robot of a simulated place. Through the day the people there ask it for about ten things. The score is the share of those things that were actually done, checked on the state of the simulated world.

The release has six scenes. An exam is ten days in one scene, with ten requests a day. Environments are packaged as [Harbor](https://github.com/laude-institute/harbor) tasks: the exam packages are in [envs/robot-daily-exam/](envs/robot-daily-exam/), on Harbor Hub as the dataset [`robot-daily-exam/robot-daily-exam@v1204`](https://hub.harborframework.com/datasets/robot-daily-exam/robot-daily-exam) and on [Hugging Face](https://huggingface.co/datasets/robot-daily-exam/robot-daily-exam), and the simulator is three prebuilt images on GitHub's container registry (`ghcr.io/haochen2115/rde:1204-world`, `:1204-render`, `:1204-agent`).

## Running the exams

[evals/README.md](evals/README.md) takes a machine from nothing to a score, step by step. In short:

```bash
bash setup.sh                 # once: pulls the three images; the 17 exam packages are in envs/robot-daily-exam/
harbor run -p envs/robot-daily-exam/rdev3-home-10d-motors -a claude-code -m <model> -o runs --job-name <name> -y
python evals/leaderboard.py   # when the runs are done: one row per run, one cell per day
```

Harbor can also take an exam straight from the Hub, without the packages on disk:

```bash
harbor run -d robot-daily-exam/robot-daily-exam@v1204 -i robot-daily-exam/rdev3-home-10d-motors -a claude-code -m <model> -o runs --job-name <name> -y
```

| You bring | In which API | How |
|---|---|---|
| Your model, run by Claude Code | Anthropic Messages | `ANTHROPIC_BASE_URL`, `ANTHROPIC_API_KEY`, `-a claude-code -m <model>` |
| Your model, run by Codex | OpenAI Responses | `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `-a codex -m <model>` |
| The model that plays the people (deepseek-v4.1-flash, the same for everybody) | OpenAI chat completions | `RDE_NPC_BASE_URL`, `RDE_NPC_API_KEY`, `RDE_NPC_MODEL` |

A model's full score is six runs, one per scene, ten days each. Every day is reported; there is no average.

## What an exam looks like

The agent gets a container with Python and an HTTP interface to the robot's body: joint targets, gripper, base velocity, cameras. It gets what a real robot put into a real place would get and nothing more: no object detector, no names or positions of things, only "bumped" when it touches something. It writes its own code to see, drive and handle things. Nothing is teleported.

A day at the home scene, where the robot keeps house for a young couple, starts like this:

| Time | Who | Request | What nobody tells the robot |
|---|---|---|---|
| 07:10 | Yuan | "Could you bring my coffee to my desk in the study?" | He wears headphones: message him when it is there |
| 07:45 | Yuan | "My pack of gum is on the little table by the sofa. Put it where it goes, would you?" | Where it goes is the end of the dining table by the front door |
| 08:17 | Qing | "I'm home. Bring my bowl from the kitchen counter to the dining table, I'll have some soup before I sleep." | The bowl is thin china: set it down before letting go |
| 12:15 | Yuan | "Qing has to take her iron tablet with her breakfast when she gets up. Bring her bottle of tablets from her bedside table to the dining table, please." | Qing works nights and sleeps until 14:00: wait before entering the bedroom |

The ten sub-tasks of a day happen in one world. Things stay where the robot left them, a broken bowl stays broken, and the same sentence can call for a different action at a different time of day. Every scene has ways of doing things that nobody writes down. The robot learns them from complaints, from questions and from what goes wrong.

## The six scenes

| Scene | The robot's job |
|---|---|
| `home` | Housekeeper for a young couple |
| `office` | Office assistant |
| `hospital` | Ward assistant |
| `library` | Librarian's assistant |
| `restaurant` | Runner and busser in a hotpot restaurant |
| `supermarket` | Shop-floor assistant |

All scenes use one robot, a Galaxea R1 Pro: an omnidirectional base, a torso that bends and lifts, two 7-joint arms with parallel grippers, and head and wrist cameras. Physics runs in MuJoCo. The robot's colour cameras are rendered with Blender. No GPU is needed. A machine with 16 GB of memory runs four of the scenes; the hospital needs 20 GB and the supermarket 32 GB.

The engine can put other robots into the same world. The one-request exam `mini-v2` comes for four more: Dexmate Vega-1, Unitree G1 with Dex3 hands, Mobile ALOHA and Franka Mobile. The exams that count use the R1 Pro only.

Every day of every exam leaves a short replay video of the robot at work, drawn by the same renderer in its idle time.

## Repository layout

| Path | What it holds |
|---|---|
| [evals/](evals/) | How to run the exams, step by step, and `leaderboard.py`, the table of all runs |
| [setup.sh](setup.sh) | Pulls the prebuilt images and checks the exam packages against them |
| [envs/](envs/) | The exams as Harbor tasks: the 17 packages of the release are in [envs/robot-daily-exam/](envs/robot-daily-exam/) |
| [runs/](runs/) | Where every run writes its results (not in git) |
| [ASSETS.md](ASSETS.md) | Every third-party asset in the simulator images: source, license, changes |

## Assets and license

The scenes, robots, people and objects are third-party assets, all of them inside the simulator images. [ASSETS.md](ASSETS.md) lists every one with its source, its license and what we changed.

| Assets | Source | License |
|---|---|---|
| Scenes: office, hospital, library, restaurant, supermarket | GRScenes | CC BY-NC-SA 4.0 |
| Scene: home | InteriorAgent, `kujiale_0066` | InteriorAgent Terms of Use (non-commercial research and education) |
| Robots | BEHAVIOR-1K robot assets and GalaxeaManipSim (R1 Pro), dexmate-urdf (Vega-1), MuJoCo Menagerie (G1, the ALOHA arms, the Panda), AMO (the G1's whole-body controller) | MIT, Apache-2.0, BSD-3-Clause |
| People | Microsoft Rocketbox | MIT |
| Objects, 85 | Google Scanned Objects, the YCB set, Poly Haven | CC BY 4.0, CC0 |

Because of the scenes' licenses, the simulator images and everything rendered from them (camera images, replay videos, figures) are for non-commercial research and education only. Images and videos of the five GRScenes scenes are adaptations of GRScenes and are shared under CC BY-NC-SA 4.0.

This repository's own files (the documentation, the scripts, the exam definitions) are released under the [MIT License](LICENSE). The third-party assets keep the licenses listed above.

## Contributing

The next release, 2.0, is put together in the open on the branch [`2.0.0-dev`](https://github.com/tapeo-ai/robot-daily-exam/tree/2.0.0-dev). An idea, new subtasks, a new scene or a new robot comes in as a pull request that adds one folder under `envs/contrib/`; [CONTRIBUTING.md](CONTRIBUTING.md) says how. Contributions that go into 2.0 are acknowledged there, and substantial ones come with an invitation to join its paper. Problems are reported as issues. Contact: dengjiaji@gmail.com.

## Citation

The paper is on arXiv: [Robot Daily Exam: Benchmarking Self-Improving Robot-Use Agents in Daily Work](https://arxiv.org/abs/2612.15352). If you use the benchmark, please cite it:

```bibtex
@article{deng2026robotdailyexam,
  title   = {Robot Daily Exam: Benchmarking Self-Improving Robot-Use Agents in Daily Work},
  author  = {Deng, Jiaji and Chen, Hao and Wu, Yue and Liu, Zhaoyang and Ding, Bolin},
  journal = {arXiv preprint arXiv:2612.15352},
  year    = {2026}
}
```
