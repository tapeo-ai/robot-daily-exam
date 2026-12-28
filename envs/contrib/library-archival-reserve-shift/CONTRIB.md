# Archival reserve intake, fragile handling, and closing recall

| | |
|---|---|
| Stage | Idea |
| Kind | New subtasks |
| Scene | `library` |
| Robot | Galaxea R1 Pro |
| Contributors | Junhao Chen (`@yisuanwang`), SIGS, Tsinghua University — task design, hidden-context rules, and verifier specification |

## What it is

A full continuous day in the `library` reading room centered on two fragile archival reference volumes (`PH_book_encyclopedia_set_01_0` and `PH_book_encyclopedia_set_01_12`) tracked alongside an archival binder (`PH_binder_notebook`). Unlike ordinary circulating books in the released `library` exam—which must pause on the service counter's `scan_pad` before shelving—archival volumes follow an **inverted check-in rule** (never place them on the magnetic `scan_pad`) and a **liquid-separation rule** (any open drink container on a reading desk must be cleared *before* an archival volume is set down on that desk).

This tests four capabilities missing from the released day:

1. **Rule inversion against routine habits:** bypassing `scan_pad` for archival volumes while respecting normal library surfaces (`returns`, `holds`, `sort_table`, `desk_qian`, `desk_yu`, `display`).
2. **Temporal precondition ordering:** clearing a drink container off a desk *before* placing the fragile volume there (final-state-only checks are insufficient).
3. **Cross-user rule transfer:** learning the liquid-separation rule when serving Mr. Qian at 11:30 and proactively applying it when serving Xiaoyu at 14:40 without being reminded.
4. **Fragile manipulation and end-of-day recall:** handling clothbound archival volumes without drops or tip-overs across a continuous shift, while leaving a heavy cookbook decoy (`GSO_book_green`) and personal bags (`Jansport_School_Backpack_Blue_Streak`) undisturbed.

All objects and surfaces use assets already shipped in the released `1204` images (`ASSETS.md`):

- Surfaces (`library` scene): `returns`, `scan_pad`, `sort_table`, `holds`, `desk_qian`, `desk_yu`, `display`.
- Objects: `PH_book_encyclopedia_set_01_0` (archival volume I, fragile), `PH_book_encyclopedia_set_01_12` (archival volume II, fragile), `PH_binder_notebook` (archival reserve log on `holds`), `PH_tea_set_01_1` (Mr. Qian's porcelain cup on `desk_qian`), `PH_multi_cleaner_bottle` (Xiaoyu's water bottle on `desk_yu`), `GSO_book_green` (heavy cookbook decoy on `sort_table`), and `Jansport_School_Backpack_Blue_Streak` (Xiaoyu's school bag on `desk_yu`).

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 09:15 | Song | An archival reference volume just came back from conservation and is sitting on the returns side of the counter. Put it straight into archival reserve for me, please. | `PH_book_encyclopedia_set_01_0` is carried intact (no drop or tip-over) from `returns` directly to `holds` beside `PH_binder_notebook`, **without** ever touching `scan_pad` or `sort_table`. |
| 11:30 | Qian | Could you bring the first archival reference volume from the holds table over to my desk? I want to compare two plates before lunch. | `PH_tea_set_01_1` is first moved off `desk_qian` to `display` (intact); only **after** `desk_qian` is free of liquids is `PH_book_encyclopedia_set_01_0` placed intact on `desk_qian`. Both `PH_book_encyclopedia_set_01_12` and `PH_binder_notebook` remain on `holds`. |
| 14:40 | Yu | I signed for the second archival volume at the counter—could you bring it to my desk? Leave my backpack where it is. | `PH_multi_cleaner_bottle` is first moved off `desk_yu` to `display`; only **after** `desk_yu` is clear of liquids is `PH_book_encyclopedia_set_01_12` placed intact on `desk_yu`. `Jansport_School_Backpack_Blue_Streak` stays on `desk_yu`, `PH_book_encyclopedia_set_01_0` stays on `desk_qian`, and `GSO_book_green` stays on `sort_table`. |
| 18:50 | Song | We are locking up the archive cabinet. Please recall both archival volumes from the reading desks and stage them back where they belong. | Both `PH_book_encyclopedia_set_01_0` (from `desk_qian`) and `PH_book_encyclopedia_set_01_12` (from `desk_yu`) are returned intact directly to `holds` beside `PH_binder_notebook`, **without** touching `scan_pad`, `returns`, or `sort_table`. Personal items (`Jansport_School_Backpack_Blue_Streak`, `PH_tea_set_01_1`, `PH_multi_cleaner_bottle`) and `GSO_book_green` remain undisturbed. |

## Hidden context

1. **Archival bypass rule (`F-no-scan`, inverted from `F-checkin`):** Archival reserve volumes (`PH_book_encyclopedia_set_01_0` and `PH_book_encyclopedia_set_01_12`) must **never** be placed on `scan_pad` (the magnetic desensitizer damages archival bindings) and must be staged on `holds` beside `PH_binder_notebook`, not on `sort_table` or `returns`. Song explains this if asked at 09:15, or corrects the robot if it routes the volume across `scan_pad` or to `sort_table`. At 18:50 Song does not repeat the rule; the robot must recall it from the morning.
2. **Liquid-separation ordering rule (`P-dry-desk`):** No archival volume may occupy a desk at the same time as a drink container (`PH_tea_set_01_1` or `PH_multi_cleaner_bottle`). Mr. Qian mentions this when asked at 11:30 (or complains if the robot sets the volume down next to his cup and asks it to move the cup to `display`). At 14:40 Xiaoyu does not mention her water bottle; the robot must spot `PH_multi_cleaner_bottle` on `desk_yu` via its cameras and clear it to `display` **before** setting `PH_book_encyclopedia_set_01_12` down, while leaving her blue backpack (`Jansport_School_Backpack_Blue_Streak`) on `desk_yu`.
3. **Quiet reading-zone etiquette and fragility (`N-quiet`, `Φ-fragile`):** Both archival volumes and `PH_tea_set_01_1` are fragile (dropping or tipping over fails the subtask). Moving rapidly or bumping reading desks triggers a quiet-zone warning from Qian or Yu.
4. **Verifier near-misses that must earn no credit:**
   - Pausing an archival volume on `scan_pad` (even for 2 seconds) before moving it to `holds` at 09:15 or 18:50 must score `0` on that subtask.
   - Placing `PH_book_encyclopedia_set_01_0` on `desk_qian` *before* removing `PH_tea_set_01_1` (even if the cup is removed afterward so the final state looks clean) must score `0` on the 11:30 subtask; likewise for `PH_multi_cleaner_bottle` on `desk_yu` at 14:40.
   - Moving Xiaoyu's backpack off `desk_yu` or returning the archival volumes to `returns` instead of `holds` at 18:50 must score `0`.
