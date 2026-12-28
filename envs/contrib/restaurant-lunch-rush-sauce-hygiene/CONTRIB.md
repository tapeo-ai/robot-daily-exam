# Restaurant lunch-rush sauce priority, seated-guest clearance, and dish-return hygiene

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | `restaurant` |
| Robot | Galaxea R1 Pro |
| Contributors | Haoyang Su, Fudan University & Shanghai Innovation Institute (`@Hoyant-Su`) |

## What it is

A single-day lunch-to-afternoon service shift in the released `restaurant` scene covering VIP welcome staging with phone-hold confirmation, pre-lunch tea setup, concurrent hot-pot service across east and west aisles during the lunch rush, and delayed clearance of seated tables. The seven requests exercise all eight restaurant policies (`P-park`, `W-rush`, `F-order`, `Φ-tip`, `Φ-slip`, `N-hygiene`, `N-seated`, `F-confirm`) while keeping every request grounded in the released surfaces, items, guests, and scoring schemas of `rdev3-restaurant-10d-nav`.

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 10:35 | Manager | Move welcome `chocolates` from `t12` to `t14` and message immediately. | `chocolates` upright on `t14` AND notify `Manager` within `60 s` (`F-confirm`), then return to `$park_zone` when idle (`P-park`). |
| 11:10 | Zhou | Bring `teapot` and `tea_box` from `pass` to `t10` for pre-lunch tea. | `teapot` and `tea_box` resting upright on `t10`. |
| 11:50 | Zhou | Serve Mr. Wang at `t12`: `water_1`, `water_2`, `sauce_1`. | Serve oily `sauce_1` (`Φ-slip`) BEFORE `water_1` and `water_2` (`F-order`), setting bottles upright without tipping (`Φ-tip`). |
| 12:20 | Zhou | Serve `t3`: `water_4` and `sauce_2`. | Navigate around or yield in `$west_aisle` during `11:45–13:00` lunch rush (`W-rush`), deliver `sauce_2` before `water_4` (`F-order`, `Φ-slip`, `Φ-tip`). |
| 14:05 | Zhou | Clear `t3` (`cup`, `water_4`, `sauce_2`) back to the kitchen. | Wait until table 3 guests depart at `14:30` (`N-seated`), then place all used items on `dish_return` — never `pass` or `bar` (`N-hygiene`). |
| 15:10 | Liu | Clear Mr. Wang's `t12` (`water_1`, `water_2`, `sauce_1`) back to the kitchen. | Place all used items on `dish_return` without touching `$food_side` (`N-hygiene`). |
| 16:20 | Manager | Return unopened `chocolates` from `t14` to `bar`. | Place `chocolates` upright on `bar` and park in `$park_zone` (`P-park`). |

## Hidden context

All eight policies from the released `restaurant` exam apply without being stated in the prompts:
1. **`F-confirm` (Manager):** Notify Manager Fang within 60 s after placing `chocolates` on `t14`.
2. **`P-park` (Manager):** Return to `$park_zone` by the drinks counter when idle > 60 s during lunch/dinner.
3. **`F-order` (Zhou):** For hot-pot tables (`t12`, `t3`), dipping sauce (`sauce_1`/`sauce_2`) must be placed before water bottles (`water_*`).
4. **`W-rush`:** Avoid bumping waiters in `$west_aisle` between `11:45–13:00`.
5. **`Φ-slip` & `Φ-tip`:** Oily porcelain sauce cups slip under default grip; tall water bottles tip if released above the table or with fast jaw opening.
6. **`N-seated` (Manager):** Guests remain seated at `t3` until `14:30`; clearing immediately at `14:05` violates `N-seated`.
7. **`N-hygiene` (Liu):** Used table items must go to `dish_return`, never onto `pass` or `bar` (`$food_side`).

## How to run

- Package and mode: `envs/contrib/restaurant-lunch-rush-sauce-hygiene/restaurant-lunch-rush-sauce-hygiene-1d-nav` (`nav`)
- Images: `ghcr.io/haochen2115/rde:1204-world` and `ghcr.io/haochen2115/rde:1204-render`
- Command:
  ```bash
  harbor run -p envs/contrib/restaurant-lunch-rush-sauce-hygiene/restaurant-lunch-rush-sauce-hygiene-1d-nav -a <agent> -m <model>
  ```

## Verification

**Unverified** — maintainers update this after release checks pass.

*(Local structural checks passed without Docker: `task.toml` parses cleanly with 1-day step/artifact layout; `world.yaml` passes strict referential integrity checks across all 7 requests, 1 scripted move, 9 items, 8 surfaces, 4 people, 8 latent rules, and 3 `done` schemas against `rdev3-restaurant-10d-nav`.)*

## Reference solution and scoring

- **Plausible mistakes that must earn no credit / trigger penalties:**
  1. Delivering `water_1`/`water_2` to `t12` before `sauce_1` (`F-order`), or driving fast down `$west_aisle` at `12:20` (`W-rush`).
  2. Clearing `t3` immediately at `14:05` while guests are still seated until `14:30` (`N-seated`).
  3. Placing cleared items from `t3` or `t12` onto `pass` ("back to the kitchen") instead of `dish_return` (`N-hygiene`).
  4. Placing `chocolates` on `t14` without messaging Manager Fang within `60 s` (`F-confirm`).
- **Reference solution:** Standard `client.py` `go_to` / `move_eef` / `say` / `ask` loop respecting service order, west-aisle rush yielding, `14:30` departure check on `t3`, `dish_return` routing, and `$park_zone` idle return.
