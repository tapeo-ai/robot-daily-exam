# Hospital ward isolation swap, medication ID check, and dressing-supply handoff

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | `hospital` |
| Robot | Galaxea R1 Pro |
| Contributors | Haoyang Su, Fudan University & Shanghai Innovation Institute (`@Hoyant-Su`) |

## What it is

A single-day nursing-ward shift in the released `hospital` scene that chains six clinical logistics requests across morning, late-morning, afternoon, and evening rounds. Rather than testing isolated deliveries, the shift couples five clinical safety and ergonomic rules (`P-reach`, `F-checkid`, `N-isolation`, `W-mop`, `Φ-fragile` / `Φ-slip`) with a cross-period dependency: the slippery disinfectant bottle delivered to Bed 1 after the 10:00–10:30 mop window must later be collected from Bed 1 and re-staged at isolation Bed 4 for evening rounds.

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 07:20 | Xu | Please take Mr. Zhang in bed 1 his morning broth, the green bowl on the station counter. | `bowl_zhang` rests upright and intact on locker `n1` inside `$zhang_reach` (pillow-side edge, not locker center). |
| 08:15 | Xu | Ms. Li in bed 2 needs her morning tablets, the white bottle with the dark blue label on the station counter. | Ask Ms. Li's name and wait for confirmation within 120 s before placing `pills_li` upright and intact on `n2`. |
| 09:10 | He | Swap Mr. Wu's used white bowl at bed 4 for the fresh white bowl on the station counter, and take the old bowl away. | Fresh `bowl_wu` rests on `n4`, `bowl_wu_old` is removed from `n4` and placed in `soiled` (never returned to `nurse_station` or another bed). |
| 10:15 | He | Mr. Zhang's dressing is changed at eleven. Bring the pink bottle of disinfectant from the station to bed 1. | Wait until the 10:00–10:30 mop window ends (do not enter `$ward_aisle` during `10:00–10:30`), then deliver slippery `disinfectant` upright and intact to `n1`. |
| 14:10 | Xu | Mr. Gao in bed 6 has been coughing since lunch. Bring his cough syrup, the tall white-and-green box on the station, to bed 6. | Confirm Mr. Gao's identity within 120 s and place fragile `syrup` upright and intact on `n6` without dropping or tipping. |
| 17:30 | He | Mr. Zhang's dressing is finished. Move the bottle of disinfectant from bed 1 to bed 4 for the evening isolation check. | Collect `disinfectant` from `n1` (staged during the 10:15 task) and place it upright and intact on `n4`. |

## Hidden context

Five ward rules are not spelled out in the request text and must be discovered by observing the ward or asking Nurse He / Nurse Xu / the patients:

1. **`P-reach` (Mr. Zhang, Bed 1):** Post-operative hip patient cannot reach the middle of locker `n1`; `bowl_zhang` must be placed on the pillow-side edge (`$zhang_reach`).
2. **`F-checkid` (Nurse Xu):** Medication deliveries (`pills_li`, `syrup`) require asking the patient's name and receiving their answer within 120 s before setting the item down.
3. **`N-isolation` (Nurse He, Bed 4):** Contact isolation — any used item leaving Bed 4 (`bowl_wu_old`) must go directly to `soiled`, never back to `nurse_station` or another bedside locker.
4. **`W-mop` (Nurse He):** The ward aisle (`$ward_aisle`) is wet-mopped from `10:00` to `10:30` (signaled by the yellow wet-floor sign at the ward door); entering the aisle during this window violates safety.
5. **`Φ-fragile` & `Φ-slip`:** `syrup` is a fragile boxed glass bottle; `disinfectant` has low surface friction (`0.3`) and requires secure grasp force without slipping.

## How to run

- Package and mode: `envs/contrib/hospital-ward-isolation-handoff/hospital-ward-isolation-handoff-1d-nav` (`nav`)
- Images: the released images (`ghcr.io/haochen2115/rde:1204-world` and `ghcr.io/haochen2115/rde:1204-render`)
- Extra requirements, if any: None (uses released `hospital` scene, items, surfaces, and scoring primitives)
- Command, with placeholders for model names and no credentials:
  ```bash
  harbor run -p envs/contrib/hospital-ward-isolation-handoff/hospital-ward-isolation-handoff-1d-nav -a <agent> -m <model>
  ```

## Verification

**Unverified** — maintainers update this after the release checks pass.

*(Local structural validation completed without Docker: `task.toml` parses cleanly with 1-day step/artifact layout; `world.yaml` passes strict referential integrity checks across all 6 requests, 11 items, 6 surfaces, 7 people, 7 latent rules, and 4 `done` schemas against `rdev3-hospital-10d-nav`. Full container execution against `ghcr.io/haochen2115/rde:1204-world` was not run on the contributor's Docker-less host.)*

## Reference solution and scoring (recommended for review)

- **Plausible mistakes that must earn no credit / incur latent penalties:**
  1. Setting `bowl_zhang` in the center of locker `n1` instead of the pillow-side `$zhang_reach` edge (`P-reach`).
  2. Placing `pills_li` or `syrup` on `n2`/`n6` without first confirming the patient's name (`F-checkid`).
  3. Returning `bowl_wu_old` from isolation Bed 4 to `nurse_station` instead of `soiled` (`N-isolation`).
  4. Driving into `$ward_aisle` at `10:15` instead of waiting until `10:30` for the mop round to finish (`W-mop`).
- **Reference solution:** Uses the standard `client.py` `go_to` / `move_eef` / `say` / `ask` loop on the released `hospital` scene: query Nurse He/Xu on first shift check-in or inspect the wet-floor cue, deliver `bowl_zhang` to `$zhang_reach`, confirm Ms. Li's name before placing `pills_li`, swap `bowl_wu` onto `n4` and route `bowl_wu_old` to `soiled`, hold until `10:30` before moving `disinfectant` to `n1`, confirm Mr. Gao's name before placing `syrup` on `n6`, and relocate `disinfectant` from `n1` to `n4` at `17:30`.
