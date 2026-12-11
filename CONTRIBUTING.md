# Contributing to Robot Daily Exam

The current release has six scenes, each a ten-day exam of ten subtasks a day. The next one, 2.0, is put together in the open, on the branch [`2.0.0-dev`](https://github.com/tapeo-ai/robot-daily-exam/tree/2.0.0-dev), and anyone can add to it: an idea, new subtasks for a scene, a new scene, a new robot.

| You want to | How |
|---|---|
| Put a model or an agent harness on the leaderboard | Run the exams and submit on the website: [evals/README.md](evals/README.md#submitting-to-the-leaderboard) |
| Contribute to 2.0: an idea, subtasks, a scene, a robot | Open a pull request to `2.0.0-dev` that adds one folder under `envs/contrib/` |
| Report a problem | Open an issue with the "Problem report" form |
| Fix the documentation or a script | Open a pull request to `main` |

If you would rather not use GitHub, email is just as welcome: send the same content to **dengjiaji@gmail.com**, with the same title as the subject, and we answer by email.

## Contributing to 2.0

### One contribution is one folder

```
envs/contrib/<name>/
  CONTRIB.md        what it is, who made it, how to run it
  <package>/        a Harbor package, once there is one (or several, such as one per mode)
  docker/           for a new scene or robot: the Dockerfiles of your images
```

`<name>` is short and in lower case, the scene first: `hospital-night-shift`, `cafe-barista`. Start `CONTRIB.md` from [the template](https://github.com/tapeo-ai/robot-daily-exam/blob/2.0.0-dev/envs/contrib/TEMPLATE/CONTRIB.md).

How much the folder holds is up to you. It can grow over several pull requests, yours or someone else's:

| Stage | The folder holds | What it takes |
|---|---|---|
| Idea | `CONTRIB.md` only: the place, the robot's job, the users, the subtasks, the hidden context | Nothing has to run |
| Runnable | The package as well, on the released images | The [validation](#validation) |
| Runnable, with a new scene or robot | The package, your images on a public registry, their Dockerfiles, the list of assets and licenses | The validation |

### The pull request

1. Fork the repository. In the fork dialog, clear "Copy the `main` branch only", so that your fork has `2.0.0-dev`.
2. Branch from `2.0.0-dev` and add your folder. Leave everything outside it as it is.

   ```bash
   git clone https://github.com/<you>/robot-daily-exam && cd robot-daily-exam
   git checkout -b <name> origin/2.0.0-dev
   ```

   If your fork has only `main`, take the branch from this repository instead:

   ```bash
   git remote add upstream https://github.com/tapeo-ai/robot-daily-exam
   git fetch upstream 2.0.0-dev && git checkout -b <name> upstream/2.0.0-dev
   ```

3. Open the pull request with `2.0.0-dev` as its base. GitHub proposes `main`: change it in the "base" menu above the title. If it went to `main` all the same, we move it; nothing has to be opened again.
4. Fill in the description. For a runnable contribution it carries the [validation](#validation): what you ran, and whatever else you want to show, dropped straight into the description box.
5. Give it one of these titles:

| Title | For |
|---|---|
| `[Idea] <one line>` | An idea |
| `[Subtasks] <scene>: <one line>` | New subtasks, users or hidden context in one of the six scenes |
| `[Scene] <place>: <one line>` | A new scene |
| `[Robot] <robot>: <one line>` | A new robot |

For example: `[Subtasks] hospital: night-shift handover, four subtasks`.

An idea needs no fork on your machine: on the `2.0.0-dev` branch, GitHub's "Add file" button creates `envs/contrib/<name>/CONTRIB.md` and opens the pull request for you.

### Subtasks in an existing scene

A package is about 200 KB of text and runs on the released images, so nothing has to be built.

1. Copy the package of the scene, for example `envs/robot-daily-exam/rdev3-home-10d-motors`, into your folder. [envs/README.md](envs/README.md) describes what each file is.
2. Give it a name of its own, as the folder's name and as `name` in `task.toml`, so that it is not taken for one of the released exams.
3. Change the day. The users, the items, the subtasks (the files call them requests), the hidden context and the scoring are in `environment/world/world.yaml`; what the cameras draw is in `environment/render/stage.json`. Items come from the objects already in the images, listed in [ASSETS.md](ASSETS.md). The released packages are the reference for the format.

### A new scene or a new robot

Scenes, robots and objects live in the images, so this kind comes with images of your own. The released images are the reference for how they are laid out.

1. Look at how the released images hold a scene and a robot. A scene is one folder, `/assets/scenes/<scene>/` in the world image and `/drawn/scenes/<scene>/` in the render image, with the same content: the drawn scene (`scene.usdc`, its materials and textures) and its collision model (`mjcf/`). A robot is one folder under `robots/` beside them, and a profile in `/app/env_server/venue/robots/` of the world image.
2. Build your images on the released ones (`ghcr.io/haochen2115/rde:1204-world`, `:1204-render`) and push them to a public registry such as ghcr.io or Docker Hub. Name them in your package's `environment/docker-compose.yaml`, so that the package runs as it is.
3. Put the Dockerfiles into `docker/` in your folder. The files they add (scenes, meshes, textures) are too large for git: say in `CONTRIB.md` where they can be downloaded.
4. List every third-party asset with its source and its license, in the form of [ASSETS.md](ASSETS.md). The license has to allow redistribution for research.

### Validation

A runnable contribution shows, in the description of its pull request, that it has been tried: the environment comes up, and a day has been worked in it. Everything else is welcome but not asked for.

| | What | How |
|---|---|---|
| Required | The environment starts | `RDE_NPC_BACKEND=off harbor task start-env -p envs/contrib/<name>/<package>` |
| Required | A day has been worked in it | `harbor run -p envs/contrib/<name>/<package> -a <harness> -m <model> -o runs --job-name <job name> -y`, with any model and harness, and the users' model set as in [evals/README.md](evals/README.md). Say what you ran and what came of it |
| Optional | What it looks like | A few camera images and the day's replay video, dropped into the description box of the pull request, where they play in the page. GitHub takes up to 10 MB a file, `.mp4`, `.mov` or `.webm` (H.264 plays everywhere) |
| Optional | The score | The `reward.json` of the days, pasted into the description |
| Optional | A run can be inspected | Remove the keys and upload it to Harbor Hub as public: `bash evals/redact_runs.sh runs/<job name>`, then `harbor upload runs/<job name> --public`. Give the job link |

A low score is fine, and tells us the day is not trivial: today's models complete few subtasks, and that is what the benchmark measures. What we want to see is that the day runs and reads the way you meant it to; we look at the rest ourselves when we review.

Runs, pictures and videos stay out of git. A run folder holds your model's key until `redact_runs.sh` has removed it, so a pull request carries links to Harbor Hub and never the folder itself; pictures and videos belong in the description, where they stay with the pull request and do not grow the repository.

### What happens next

1. We look at the pull request and answer in it. For a runnable contribution we run it on our machines and check that every subtask can be done, that the scoring is fair, and that the licenses allow redistribution. We may ask for changes.
2. We merge it into `2.0.0-dev`. A merged contribution is a candidate for 2.0 and is there for everyone to run and to build on.
3. For the release we choose among the candidates, regenerate the packages and rebuild the images ourselves, so the released files may differ in detail from yours. The chosen ones move to `envs/robot-daily-exam/`.
4. Contributions that go into 2.0 are acknowledged in its release notes and in its paper. For substantial contributions we invite the contributors to join the paper as authors.

By opening a pull request you agree that the files in it are released under this repository's [MIT license](LICENSE).

## Reporting a problem

Open an issue with the "Problem report" form, titled `[Problem] <package>: <one line>`, or send the same by email. The form asks for:

- the package (scene and mode) and the release (`1204`);
- the machine (cores, memory, operating system) and the Harbor version;
- the agent harness and the model;
- what you expected and what happened, with the lines of the log that show it;
- the Harbor Hub job link, if the run is uploaded.

Run `bash evals/redact_runs.sh runs/<job name>` before you copy anything out of a run, and never paste an API key into an issue. [evals/README.md](evals/README.md) has notes on some failures we have seen; please look there first.

## Fixes to the documentation and the scripts

Pull requests to `main` are welcome for the documentation and for the scripts in `evals/` and `setup.sh`. The packages in `envs/robot-daily-exam/` are the release as it was scored, so they stay as they are; changes to an exam come as a contribution to 2.0.
