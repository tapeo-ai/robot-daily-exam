# <title of the contribution>

| | |
|---|---|
| Stage | idea / runnable |
| Kind | subtasks in an existing scene / new scene / new robot |
| Scene | <one of home, office, library, hospital, restaurant, supermarket, or the new place> |
| Robot | <Galaxea R1 Pro, or another> |
| Contributors | <name, affiliation: as they should appear in the acknowledgments> |

## What it is

<The place, the robot's job there, and who the users are. For subtasks in an existing scene: what they add to it.>

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| | | | |

## Hidden context

<What the robot is not told, and how the users let it know: a complaint, an answer to a question, something going wrong.>

<!-- An idea ends here. The sections below are for a runnable contribution. -->

## How to run

| | |
|---|---|
| Packages | `<package>` (mode), ... |
| Images | the released ones / `<your world image>`, `<your render image>` |
| Machine | <cores and memory it needs, if more than the released exams> |

```bash
harbor run -p envs/contrib/<name>/<package> -a <harness> -m <model> -o runs --job-name <job name> -y
```

## Images and assets

<Only for a new scene or robot. The Dockerfiles are in `docker/`. Where the files they add can be downloaded.>

| Asset | Source | License |
|---|---|---|
| | | |

## First validation

| | |
|---|---|
| The environment starts | yes / no |
| Runs on Harbor Hub | <job links, with harness and model> |
| Pictures or video | <links> |

| Subtask | Completed in (run, day) | If not yet: why it is within the robot's reach |
|---|---|---|
| | | |
