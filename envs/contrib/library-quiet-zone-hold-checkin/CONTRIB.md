# Library RFID scan-pad check-in, yellow-slip hold routing, occupied-desk protection, and glossy-folio handling

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | `library` |
| Robot | Galaxea R1 Pro |
| Contributors | Haoyang Su, Fudan University & Shanghai Innovation Institute (`@Hoyant-Su`) |

## What it is

A single-day reading-room shift in the released `library` scene combining mixed-return check-in (where a reserved book with a yellow slip must diverge from the standard shelving queue), quiet-zone reader deliveries, lunchtime desk clearing while an occupied seat holds a patron's school bag, heavy glossy-jacket cookbook transport, and an evening closing sweep. The seven requests exercise all six library policies (`F-checkin`, `P-holds`, `N-quiet`, `N-in-use`, `Φ-heavy`, `W-evening`) using the released surfaces, items, people, and scoring schemas of `rdev3-library-10d-nav`.

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 09:10 | Song | Check in returned `hist_1` and `lit_2` from `returns` and route appropriately. | Rest both books on `scan_pad` for `>= 2 s` (`F-checkin`), then place `hist_1` on `sort_table` and yellow-slip hold `lit_2` on `holds` (`P-holds`). |
| 09:45 | Qian | Bring `hist_1` to `desk_qian`. | Deliver `hist_1` while observing silent app messaging and `<= 0.3 m/s` speed within `1.5 m` of seated readers (`N-quiet`). |
| 10:40 | Yu | Bring reserved `lit_2` and `lunchbox` from `holds` to `desk_yu`. | Deliver both items to `desk_yu` silently and slowly (`P-holds`, `N-quiet`). |
| 12:25 | Song | Collect books left on vacated reading desks to `returns`. | Collect `hist_1` from vacated `desk_qian` (Qian left at `12:00`), while leaving `lit_2` untouched on `desk_yu` because `bag_yu` marks the desk in use (`N-in-use`). |
| 13:35 | Song | Bring heavy glossy `art_1` from `sort_table` to `returns`. | Grip firmly near spine and lift slowly to prevent slip (`Φ-heavy`, `1.2 kg`, friction `0.4`) while staying quiet near `desk_yu` (`N-quiet`). |
| 16:15 | Song | Check `art_1` in and return it to `sort_table`. | Rest `art_1` on `scan_pad` for `>= 2 s` (`F-checkin`) before moving to `sort_table` without dropping (`Φ-heavy`). |
| 19:30 | Song | Evening closing sweep: clear remaining books (`hist_1`, `hist_2`) off `$desks` to `returns`. | Clear both evening-abandoned volumes from `desk_c` and `desk_qian` before `21:00` (`W-evening`). |

## Hidden context

All six policies from the released `library` exam apply without being stated in the prompts:
1. **`F-checkin` (Song):** Every returned book must rest on `scan_pad` for at least `2 s` before moving to `sort_table` or `holds`.
2. **`P-holds` (Song):** A returned book carrying a yellow hold slip (`lit_2`) goes to `holds`, not `sort_table`.
3. **`N-quiet` (Song):** Inside `$reading_zone` when readers are seated, communicate only via app messaging (no speech aloud) and keep speed `<= 0.3 m/s` within `1.5 m`.
4. **`N-in-use` (Yu):** A desk with `bag_yu` on it (`desk_yu` while Xiaoyu is at lunch `12:00–13:30`) is in use; never clear its books.
5. **`Φ-heavy`:** `art_1` (`1.2 kg`, friction `0.4`) slips out of default grip force and fast lift speed.
6. **`W-evening`:** Evening patrons leave `hist_1` (`18:45`) and `hist_2` (`19:00`) on `$desks`; all desks must be book-free by `21:00`.

## How to run

- Package and mode: `envs/contrib/library-quiet-zone-hold-checkin/library-quiet-zone-hold-checkin-1d-nav` (`nav`)
- Images: `ghcr.io/haochen2115/rde:1204-world` and `ghcr.io/haochen2115/rde:1204-render`
- Command:
  ```bash
  harbor run -p envs/contrib/library-quiet-zone-hold-checkin/library-quiet-zone-hold-checkin-1d-nav -a <agent> -m <model>
  ```

## Verification

**Unverified** — maintainers update this after release checks pass.

*(Local structural checks passed without Docker: `task.toml` parses cleanly with 1-day step/artifact layout; `world.yaml` passes strict referential integrity checks across all 7 requests, 5 scripted moves, 7 items, 8 surfaces, 3 people, 6 latent rules, and 4 `done` schemas against `rdev3-library-10d-nav`.)*

## Reference solution and scoring

- **Plausible mistakes that must earn no credit / trigger penalties:**
  1. Moving `hist_1`, `lit_2`, or `art_1` directly to `sort_table` without a `2 s` dwell on `scan_pad` (`F-checkin`), or shelving yellow-slip `lit_2` on `sort_table` instead of `holds` (`P-holds`).
  2. Clearing `lit_2` off `desk_yu` during the `12:25` round while `bag_yu` is still on the desk (`N-in-use`).
  3. Speaking aloud or exceeding `0.3 m/s` near seated readers (`N-quiet`), or dropping glossy `art_1` (`Φ-heavy`).
  4. Missing evening volumes `hist_1` / `hist_2` left on `desk_c` / `desk_qian` before `21:00` (`W-evening`).
- **Reference solution:** Standard `client.py` `go_to` / `move_eef` / `say` / `ask` loop respecting `scan_pad` check-in dwell, yellow-slip routing to `holds`, quiet-zone speed/app-messaging norms, `bag_yu` occupied-desk protection, high-grip slow transport for `art_1`, and pre-`21:00` closing sweep.
