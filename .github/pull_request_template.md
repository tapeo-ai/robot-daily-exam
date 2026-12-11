<!--
A contribution to 2.0 (an idea, subtasks, a scene, a robot): the base of this pull request is 2.0.0-dev, not main,
and it adds one folder, envs/contrib/<name>/. CONTRIBUTING.md has the details.
A fix to the documentation or a script: the base is main. Say what it fixes and delete the rest.
-->

## What this adds

<!-- One or two sentences. The details are in envs/contrib/<name>/CONTRIB.md. -->

- [ ] The base branch is `2.0.0-dev`
- [ ] The title begins with `[Idea]`, `[Subtasks] <scene>:`, `[Scene] <place>:` or `[Robot] <robot>:`
- [ ] Everything is inside `envs/contrib/<name>/`, with a `CONTRIB.md` made from the template
- [ ] No run folders, keys, pictures, videos or large assets in the commits

## Validation

<!-- For a runnable contribution. An idea needs none of this: delete the section. -->

- [ ] The environment starts: `RDE_NPC_BACKEND=off harbor task start-env -p envs/contrib/<name>/<package>`
- [ ] A day has been worked in it — harness and model:

**How it went**

<!-- A few lines: what you ran, what the robot got done, anything that did not behave as you meant it to. -->

## Nice to have

<!-- None of this is required. Delete what you do not have. -->

- Pictures and the day's replay video, dropped in here (up to 10 MB a file; .mp4, .mov or .webm):
- The score — the `reward.json` of the days:
- The run on Harbor Hub (public, keys removed with `evals/redact_runs.sh`):

## New scene or robot

<!-- Only if the contribution brings images of its own; otherwise delete the section. -->

- [ ] The images are on a public registry, and the package names them
- [ ] The Dockerfiles are in `docker/`, and `CONTRIB.md` says where the added files can be downloaded
- [ ] Every third-party asset is listed in `CONTRIB.md` with its source and its license
