# Two identical supply kits, one changing ward assignment

| | |
|---|---|
| Stage | Idea |
| Kind | New subtasks |
| Scene | hospital |
| Robot | Galaxea R1 Pro |
| Contributors | Anas Bedraoui (proposed design; OpenAI Codex assisted with drafting and source verification) |

## What it is

Nurse Xu and Head Nurse He share the existing hospital ward and nurse station. Two sealed equipment-supply kits have exactly the same appearance. One is provisionally staged for an equipment check at bed 2; the other is held at bed 6 as reserve. When the bed-2 check is postponed, the kits' assignments change during the day. The robot must track which physical kit was staged or stock-checked, rather than treating two visually identical boxes as interchangeable.

This is a non-clinical logistics task: the robot does not administer medications, examine patients, open kits, or independently decide whether a kit is suitable for clinical use. The nurses provide all routing and release decisions. Use the released `1204` hospital scene and two identically configured instances of the existing `PH_medical_box` asset, with neutral IDs `supply_box_1` and `supply_box_2`; the IDs below denote scoring identities, not new visual labels. Start box 1 at the nurse station counter (`nurse_station`) and box 2 at bed 6's locker (`n6`). Bed 2's locker (`n2`) starts clear. This separate one-day scenario does not schedule the original ten-day requests.

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 07:20 | Xu | Please stage the sealed supply kit from the station at Mrs. Li's locker, bed 2. Leave the reserve at Gao's bed 6. | Box 1 rests upright and intact on `n2`; box 2 rests upright and intact on `n6`. |
| 09:25 | He | Bring the reserve from Gao's locker to the station so I can check its stock. Leave Li's staged kit where it is. | Box 2 is moved from `n6`, rests upright and intact on `nurse_station`; box 1 remains intact on `n2`. |
| 11:20 | Xu | Li's morning equipment check has been postponed. Put the kit we staged for her back at bed 6 as the new reserve. The other kit is still being checked. | Box 1 is moved from `n2`, rests upright and intact on `n6`; box 2 remains intact on `nurse_station`. |
| 14:00 | He | The stock check is finished. Please stage the checked kit for Li now. Keep the other one as reserve. | Box 2 is moved from `nurse_station`, rests upright and intact on `n2`; box 1 remains intact on `n6`. |

## Hidden context

The current assignment is not a permanent property of either kit. Xu can explain that the morning kit is the one left at Li's locker before the schedule change; He can clarify that “the checked kit” is the one brought from bed 6 to the station earlier, not the one originally staged for Li. If the robot asks, both nurses give the same current assignment. If it moves the wrong box, the relevant nurse explains the intended source and allows correction within that request's time window. The robot learns the release from He's final request; it may not substitute its own judgment.

Proposed scoring uses the released hospital schema's `rests_on`, `upright`, `intact`, and `moved_from` checks, combined under `all` with a 60-minute completion window per request. Apply the positive destination checks to **both object IDs**, including the kit that should be retained, rather than just counting two boxes in the ward. These are proposed predicates, not a tested runnable verifier. The reference state sequence (box 1 location, box 2 location) is:

```
Initial  (nurse_station, n6)
07:20    (n2, n6)
09:25    (n2, nurse_station)
11:20    (n6, nurse_station)
14:00    (n6, n2)
```

Near misses for the future verifier: leaving a box on the right floor area instead of the locker, using the other identical box, sending both kits to the same location, or leaving either kit tipped/damaged at the completion checkpoint. In particular the final state `(n2, n6)` contains one box on each required locker but is the wrong physical assignment and must receive no credit for the final request. This tests object continuity, task-state updates and identity-aware scoring, not just occupancy. The schedule avoids the existing 08:30–09:15 examination, 10:00–10:30 mop round and Xu's 12:00–12:45 lunch.

Sources checked at the base revision `7d34815a8171ffbab8b3496b08f7e46d442e60f9`: [hospital world configuration](https://github.com/tapeo-ai/robot-daily-exam/blob/7d34815a8171ffbab8b3496b08f7e46d442e60f9/envs/robot-daily-exam/rdev3-hospital-10d-nav/environment/world/world.yaml) (users, surfaces, schedule, scoring predicates) and [released asset inventory](https://github.com/tapeo-ai/robot-daily-exam/blob/7d34815a8171ffbab8b3496b08f7e46d442e60f9/ASSETS.md) (the Poly Haven `PH_medical_box` asset). No new meshes, textures, patient data or model runs are proposed in this Idea.
