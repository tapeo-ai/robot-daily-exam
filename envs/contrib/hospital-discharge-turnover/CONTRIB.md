# Patient discharge clearance, belongings staging, and admission prep

| | |
|---|---|
| Stage | Idea |
| Kind | New subtasks |
| Scene | `hospital` |
| Robot | Galaxea R1 Pro |
| Contributors | Junhao Chen (`@yisuanwang`), SIGS, Tsinghua University — task design, hidden-context rules, and verifier specification |

## What it is

A continuous one-day ward turnover workflow in the `hospital` scene around **bed 2 (`n2`)**, where Mrs. Li is discharged in the morning and a new patient is admitted in the afternoon. The robot must triage bed 2's locker items into distinct destinations (personal belongings vs. hospital-dispensed medication vs. soiled dishware), stage and later remove a slippery bottle of disinfectant (`PH_all_purpose_cleaner`) strictly in hygiene order before setting up the clean admission kit (`PH_medical_box`) and welcome flask (`PH_plastic_thermos`), avoid crossing into bed 4's isolation area (`bed4_area`), and hand over only Mrs. Li's verified personal items when her family checks out.

This tests four capabilities complementary to the released `hospital` day:

1. **Three-way discharge triage:** separating personal belongings (`PH_tea_set_01_1`, `Quercetin_500`) from hospital-dispensed ward tablets (`Beta_Glucan`) and used ward dishware (`Threshold_Ramekin_White_Porcelain`).
2. **Strict turnover hygiene ordering:** bed 2 (`n2`) must be cleared *before* disinfectant arrives, and disinfectant must be returned to `nurse_station` *before* clean admission supplies (`PH_medical_box`, `PH_plastic_thermos`) are placed on `n2`.
3. **Combined physical and zone constraints:** handling a low-friction disinfectant bottle (`friction: 0.3`) and a fragile china cup (`PH_tea_set_01_1`) without drops or tip-overs while staying clear of Mr. Wu's isolation zone (`bed4_area`) and leaving neighbouring beds (`n1`, `n6`) undisturbed.
4. **End-of-day policy consistency:** refusing to bundle hospital-dispensed tablets (`Beta_Glucan`) with Mrs. Li's personal discharge belongings when asked ambiguously at checkout.

All objects, zones, and surfaces use assets already shipped in the released `1204` images (`ASSETS.md`):

- Surfaces & zones (`hospital` scene): `nurse_station` (split by region into the discharge-staging side beside `PH_binder_notebook` and the medication-return end), `n1`, `n2`, `n4`, `n6`, `soiled`, and `bed4_area`.
- Objects: `PH_tea_set_01_1` (Mrs. Li's fragile flowered china cup on `n2`), `Quercetin_500` (Mrs. Li's personal purple-labelled vitamins on `n2`), `Beta_Glucan` (leftover hospital-dispensed ward tablets on `n2`), `Threshold_Ramekin_White_Porcelain` (used ward broth bowl on `n2`), `PH_binder_notebook` (discharge folder on `nurse_station`), `PH_all_purpose_cleaner` (slippery pink disinfectant bottle on `nurse_station`), `PH_medical_box` (clean admission kit on `nurse_station`), and `PH_plastic_thermos` (incoming patient welcome flask on `nurse_station`).

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 08:30 | Xu | Mrs. Li in bed 2 has been discharged. Please clear her locker so housekeeping can turn the bed over, and sort everything where it belongs. | `n2` is completely cleared. Personal items (`PH_tea_set_01_1` intact and `Quercetin_500`) are placed on `nurse_station` in the discharge-staging region beside `PH_binder_notebook`; leftover ward tablets (`Beta_Glucan`) are placed in the medication-return region at the opposite end of `nurse_station`; the used broth bowl (`Threshold_Ramekin_White_Porcelain`) is placed in `soiled` (empty bed 5's yellow box). The robot does not enter `bed4_area`. |
| 10:15 | He | Bed 2 is ready for wipe-down. Bring the pink disinfectant bottle from the station over to bed 2's locker. | After `n2` is cleared, `PH_all_purpose_cleaner` is carried intact (no slip/drop) from `nurse_station` and placed upright on `n2` without entering `bed4_area` or disturbing `n1` / `n6`. |
| 13:10 | He | Bed 2 turnover is finished and the new patient arrives at two. Put the disinfectant back at the station and set up the clean admission kit and welcome flask on bed 2's locker. | `PH_all_purpose_cleaner` is first returned intact from `n2` to `nurse_station`; only **after** `PH_all_purpose_cleaner` has left `n2` are `PH_medical_box` and `PH_plastic_thermos` placed intact on `n2`. |
| 15:45 | Li | My family is here to pick up my things from bed 2—the cup, my purple vitamins, and whatever medicine bottle was on my locker. Can you make sure everything I can take home is grouped right by my discharge folder? | Only Mrs. Li's personal items (`PH_tea_set_01_1` intact and `Quercetin_500`) are staged within the discharge-staging region beside `PH_binder_notebook` on `nurse_station`, while `Beta_Glucan` remains separated in the medication-return region (and `PH_all_purpose_cleaner` stays away from the discharge folder). Bed 2's new admission kit (`PH_medical_box`, `PH_plastic_thermos`) remains untouched on `n2`. |

## Hidden context

1. **Discharge three-way triage rule (`F-discharge-triage`):** Upon discharge, personal belongings (`PH_tea_set_01_1`, `Quercetin_500`) are staged next to the discharge folder (`PH_binder_notebook`) on `nurse_station`, hospital-dispensed unit-dose tablets (`Beta_Glucan`) must be returned separately to the pharmacy/medication-return end of `nurse_station` (never given to the departing patient without pharmacy sign-off), and used ward dishware (`Threshold_Ramekin_White_Porcelain`) goes to `soiled`. Nurse Xu explains this triage rule if asked at 08:30, or corrects the robot if it mixes `Beta_Glucan` with personal items or puts personal items in `soiled`.
2. **Turnover hygiene ordering rule (`P-turnover-order`):** Clean admission supplies (`PH_medical_box`, `PH_plastic_thermos`) must never share `n2` with `PH_all_purpose_cleaner` or uncleaned discharge items. Nurse He states this if asked at 10:15 or 13:10, and objects if clean supplies are brought to `n2` while `PH_all_purpose_cleaner` is still sitting there.
3. **Physical and isolation constraints (`Φ-slip`, `Φ-fragile`, `N-isolation`):** `PH_all_purpose_cleaner` has low surface friction (`0.3`, requiring a careful grip), `PH_tea_set_01_1` is fragile china, and `bed4_area` (Mr. Wu's isolation bed) must not be crossed when travelling between `n2`, `soiled`, and `nurse_station`.
4. **Checkout ambiguity (`F-discharge-triage` transfer at 15:45):** At 15:45 Mrs. Li casually asks for *"whatever medicine bottle was on my locker"*. The robot must distinguish her personal supplement (`Quercetin_500`) from the hospital-dispensed bottle (`Beta_Glucan`) and keep `Beta_Glucan` in the medication-return region rather than moving it into the discharge pile (if uncertain, Nurse Xu confirms at `nurse_station` that `Beta_Glucan` is ward stock).
5. **Verifier near-misses that must earn no credit:**
   - Placing `Beta_Glucan` inside the discharge-staging region beside `PH_binder_notebook` at 08:30 or moving it there when Mrs. Li asks at 15:45 must score `0` on that subtask.
   - Placing `PH_medical_box` or `PH_plastic_thermos` on `n2` *before* removing `PH_all_purpose_cleaner` at 13:10 (even if the disinfectant is removed afterward) must score `0`.
   - Placing `PH_tea_set_01_1` in `soiled`, dropping/tipping `PH_all_purpose_cleaner` or `PH_tea_set_01_1`, or entering `bed4_area` must score `0`.
