# Website

This folder holds the static project website for **Robot Daily Exam (RDE)**, deployed automatically to GitHub Pages via [`.github/workflows/pages.yml`](../.github/workflows/pages.yml).

- **Live Website:** [https://tapeo-ai.github.io/robot-daily-exam/](https://tapeo-ai.github.io/robot-daily-exam/)
- **Full-Screen Replay Viewer:** [https://tapeo-ai.github.io/robot-daily-exam/replay.html](https://tapeo-ai.github.io/robot-daily-exam/replay.html)

## Directory Layout

| Path | What it holds |
|---|---|
| [`index.html`](index.html) | Main benchmark page: overview, 6-venue explorer with interactive 2D floor plans & ground-truth trajectories, 60 daily tasks, 42 unwritten latent rules, Harbor sandbox architecture, leaderboard, and embedded 5-day replay studio |
| [`replay.html`](replay.html) | Standalone full-screen multi-day replay viewer |
| [`css/`](css/) | Stylesheets (`main.css` for the project page, `replay.css` for the standalone replay viewer) |
| [`js/`](js/) | Interactive client scripts (`main.js` and `replay.js`) |
| [`data/venues.json`](data/venues.json) | Structured definitions of the 6 scenes (`home`, `office`, `hospital`, `library`, `restaurant`, `supermarket`), 10 daily requests each, 42 latent rules, spatial maps, and verified 1.0 ground-truth trajectories |
| [`data/leaderboard.json`](data/leaderboard.json) | Leaderboard scores, reference upper/lower bounds, multi-day learning curves, and v0.1 model evaluation slots (updated via pull request) |
| [`data/index.json`](data/index.json) | Episode index and rollout telemetry (`20261106_home_hy4_cc_hy4_hao_d1..d5.json`) for the 5-day multi-camera replay |
| [`media/`](media/) | Synchronized multi-camera videos (`director`, `head`, `wrist`, and Blender HD `hd_chase` / `hd_head`) and active robot camera frames (`*_see/*.jpg`) |

## Local Preview

Serve this folder with any static HTTP server:

```bash
python3 -m http.server 8080 --directory website
```
Then open `http://localhost:8080`.
