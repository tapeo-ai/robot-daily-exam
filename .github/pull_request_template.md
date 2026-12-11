<!--
A contribution to 2.0 (an idea, subtasks, a scene, a robot): the base of this pull request is 2.0.0-dev, not main,
and it adds one folder, envs/contrib/<name>/. CONTRIBUTING.md has the details.
A fix to the documentation or a script: the base is main; the checklist below does not apply, delete it.
-->

**What this adds**

<!-- One or two sentences. The details are in envs/contrib/<name>/CONTRIB.md. -->

**Checklist for a contribution to 2.0**

- [ ] The base branch is `2.0.0-dev`
- [ ] The title begins with `[Idea]`, `[Subtasks] <scene>:`, `[Scene] <place>:` or `[Robot] <robot>:`
- [ ] Everything is inside `envs/contrib/<name>/`, with a `CONTRIB.md` made from the template
- [ ] No run folders, no keys, no large assets in the pull request

If it is runnable:

- [ ] The package starts: `RDE_NPC_BACKEND=off harbor task start-env -p envs/contrib/<name>/<package>`
- [ ] One full day was run, and the run is public on Harbor Hub (link in `CONTRIB.md`)
- [ ] `CONTRIB.md` says, for every subtask, which run completed it or why it is within the robot's reach

If it brings a new scene or robot:

- [ ] The images are on a public registry, and the package names them
- [ ] The Dockerfiles are in `docker/`, and `CONTRIB.md` says where the added files can be downloaded
- [ ] Every third-party asset is listed with its source and its license
