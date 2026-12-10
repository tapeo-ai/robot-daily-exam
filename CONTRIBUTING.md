# Contributing to Robot Daily Exam

Robot Daily Exam is released in editions. The current one has six scenes, each a ten-day exam of ten subtasks a day. We are collecting material for the next edition, and we welcome results for the leaderboard and reports of anything that does not work.

| You want to | How |
|---|---|
| Put a model or an agent harness on the leaderboard | Run the exams and submit on the website: [evals/README.md](evals/README.md#submitting-to-the-leaderboard) |
| Contribute subtasks, a scene or a robot to the next edition | Open an issue with the "Subtasks for an existing scene" or the "New scene or robot" form |
| Suggest an idea for the next edition | Open an issue with the "Idea for the next edition" form |
| Report a problem | Open an issue with the "Problem report" form |
| Fix the documentation or a script | Open a pull request |

An issue is the usual way, since it can be followed in one place. Each form sets the beginning of the title; please keep it:

| Title | For |
|---|---|
| `[Subtasks] <scene>: <one line>` | New subtasks, users or hidden context in one of the six scenes |
| `[Scene] <place>: <one line>` | A new scene |
| `[Robot] <robot>: <one line>` | A new robot |
| `[Idea] <one line>` | An idea for the next edition |
| `[Problem] <package>: <one line>` | A problem report |

For example: `[Subtasks] hospital: night-shift handover, four subtasks`, `[Problem] rdev3-library-10d-nav: the render container stops on day 3`.

If you would rather not open an issue, email is just as welcome: send the same content to **dengjiaji@gmail.com**, with the same title as the subject, and we answer by email.

## Contributing to the next edition

There are three kinds of contribution. The first two come with a first validation by the contributor; we then check and merge them.

| Kind | What it is | What you send | What we do |
|---|---|---|---|
| A | New subtasks, users or hidden context in one of the six scenes | The changed package and the results of running it | Check it and merge it into the next edition |
| B | A new scene or a new robot | Your images, the package, the results of running it, and the files and licenses behind the images | Check it, rebuild the images from your files, merge it |
| C | An idea: a place, a job, a kind of subtask, a kind of hidden context | A description | Discuss it with you, and build it if it fits |

### A. Subtasks in an existing scene

A package is about 150 KB of text and runs on the released images, so nothing has to be built.

1. Copy the package of the scene, for example `envs/robot-daily-exam/rdev3-home-10d-motors`. [envs/README.md](envs/README.md) describes what each file is.
2. Change the day. The people, the items, the subtasks (the files call them requests), the hidden context and the scoring are in `environment/world/world.yaml`; what the cameras draw is in `environment/render/stage.json`. Items come from the objects already in the images, listed in [ASSETS.md](ASSETS.md). The released packages are the reference for the format; ask us when something is unclear.
3. Validate it as described under [First validation](#first-validation).

### B. A new scene or a new robot

Scenes, robots and objects live in the images, so this kind comes with images of your own. The released images are the reference for how they are laid out.

1. Look at how the released images hold a scene and a robot. A scene is one folder, `/assets/scenes/<scene>/` in the world image and `/drawn/scenes/<scene>/` in the render image, with the same content: the drawn scene (`scene.usdc`, its materials and textures) and its collision model (`mjcf/`). A robot is one folder under `robots/` beside them, and a profile in `/app/env_server/venue/robots/` of the world image.
2. Build your images on the released ones (`ghcr.io/haochen2115/rde:1204-world`, `:1204-render`) and push them to a public registry such as ghcr.io or Docker Hub. A package picks its images with `RDE_WORLD_IMAGE` and `RDE_RENDER_IMAGE`, so yours run without any other change.
3. Write the package for the new scene and validate it as described under [First validation](#first-validation).
4. Give the names of the images together with a link to the Dockerfiles and the files you added. The released images are built by us from these files; an image alone cannot be merged.
5. List every third-party asset with its source and its license, in the form of [ASSETS.md](ASSETS.md). The license has to allow redistribution for research.

### First validation

For kinds A and B, the issue carries what shows that the day can be run and that its subtasks can be done.

| What | How |
|---|---|
| The environment starts | `RDE_NPC_BACKEND=off harbor task start-env -p <your package>` |
| An agent has worked one full day in it | `harbor run -p <your package> -a <harness> -m <model> -o runs --job-name <name> -y`, with any model and harness, in `nav` or `motors`. Set the people's model as in [evals/README.md](evals/README.md) |
| The run can be inspected | Remove the keys and upload it to Harbor Hub as public: `bash evals/redact_runs.sh runs/<name>`, then `harbor upload runs/<name> --public`. Give the job link |
| Every subtask can be done | For each subtask, name a run and the day in which it was completed. For a subtask no run has completed yet, a few lines on why it is within the robot's reach: where the item is, its size and weight, the way there |
| What it looks like | A few camera images or the day's replay video |

One run by one model is enough. A low score is fine: today's models complete few subtasks, and that is what the benchmark measures.

### What happens next

1. You open the issue with the form of your kind and fill it in, or send the same by email. The package goes in as a link to a fork or a branch, or as an attached archive.
2. We answer that we have received it. On an issue, the labels show where it stands: `received`, `in review`, `accepted`, `declined`.
3. We run it on our machines and check that every subtask can be done, that the scoring is fair, and that the licenses allow redistribution. Questions and requests for changes come back the way the contribution came in.
4. An accepted contribution goes into the next edition. We regenerate the packages and rebuild the images ourselves, so the released files may differ in detail from yours.
5. Accepted contributions are acknowledged in the release notes and in the paper of that edition. For substantial contributions we invite the contributors to join the paper as authors.

## Reporting a problem

Open an issue with the "Problem report" form, titled `[Problem] <package>: <one line>`, or send the same by email. The form asks for:

- the package (scene and mode) and the release (`1204`);
- the machine (cores, memory, operating system) and the Harbor version;
- the agent harness and the model;
- what you expected and what happened, with the lines of the log that show it;
- the Harbor Hub job link, if the run is uploaded.

Run `bash evals/redact_runs.sh runs/<name>` before you copy anything out of a run, and never paste an API key into an issue. [evals/README.md](evals/README.md) has notes on some failures we have seen; please look there first.

## Pull requests

Pull requests are welcome for the documentation and for the scripts in `evals/` and `setup.sh`. The exam packages are generated, so changes to them come as a contribution of kind A.
