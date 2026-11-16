# Website

**Status: planned. Nothing here is built yet.**

This folder will hold the project website, a static site deployed to GitHub Pages with GitHub Actions.

| Page | What it shows |
|---|---|
| Home | What the benchmark is, with a short video of a robot's day |
| Leaderboard | Scores by model and harness: the total, each scene, each kind of hidden rule, and the cost |
| Tasks | The six scenes and their sub-tasks |
| Replays | A day played back: what the robot saw, what it did, what people said, how each sub-task was judged |

Leaderboard data will be kept in this folder as plain files and changed by pull request, so every number on the site has a commit behind it.

Why the folder is called `website/` is explained in [DESIGN.md](../DESIGN.md), section 11.
