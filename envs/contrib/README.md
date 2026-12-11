# Contributions to 2.0

This folder is where Robot Daily Exam 2.0 is put together. Every folder in it is one contribution: an idea, new subtasks for one of the six scenes, a new scene, or a new robot. [CONTRIBUTING.md](../../CONTRIBUTING.md) says how to add one.

```
envs/contrib/<name>/
  CONTRIB.md        what it is, who made it, how to run it
  <package>/        a Harbor package with its solution, once there is one (or several, such as one per mode)
  docker/           for a new scene or robot: the Dockerfiles of the images
```

| Stage | The folder holds |
|---|---|
| Idea | `CONTRIB.md` only. Anyone may take it further |
| Runnable | The package and its solution as well. The day the solution scored is in the pull request that added it |

To start one, copy [TEMPLATE/CONTRIB.md](TEMPLATE/CONTRIB.md) into a folder of your own and open a pull request to `2.0.0-dev`.

Everything here is a candidate. What goes into the release is chosen when 2.0 is made; the chosen packages are regenerated and move to [envs/robot-daily-exam/](../robot-daily-exam/), which until then holds the exams of the current release. Scores on the leaderboard come from those only.

## Running a contribution

A runnable contribution runs like any exam, from the root of the repository:

```bash
RDE_NPC_BACKEND=off harbor task start-env -p envs/contrib/<name>/<package>      # the simulator comes up, no model needed
harbor run -p envs/contrib/<name>/<package> -a oracle -o runs --job-name <job name> -y          # its solution, no model needed
harbor run -p envs/contrib/<name>/<package> -a claude-code -m <model> -o runs --job-name <job name> -y
```

The solution is in the package, as `steps/d<k>/solution/solve.sh`, and scores full marks: that is how a contribution shows its day can be worked and is scored right. Its `CONTRIB.md` names the images it needs when they are not the released ones.
