# A moved booking and a two-service table reset

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | `restaurant` |
| Robot | Galaxea R1 Pro (nav) |
| Contributor | Xiao Cui, USTC · task design, implementation, reference and tests |

## What it is

A hot-pot restaurant uses table 10 for advance setup. A booking moves to table 12, where a guest joins late. The party keeps a sealed gift on the table for dinner. Staff need the robot to clear used supplies in stages and leave the gift where the recipient expects it. The two green tea boxes look alike. The one held at table 14 is the fresh refill.

## Subtasks

| Time | User | Request | What earns credit |
|---|---|---|---|
| 10:05 | Manager | Prepare table 10. | Carry both the chocolates and lunch tea from the pass. Keep the reserve at table 14. |
| 10:55 | Manager | Move the booking to table 12 and confirm it. | Move both from table 10 to the correct seat zones and message the manager within 60 robot seconds after both arrive. |
| 12:00 | Zhou | Add cocoa for a late guest. | Bring the blue box from the drinks counter to table 12 without lifting either existing box. |
| 13:20 | Liu | Clear only the opened tea. | Return lunch tea to the dish return. Leave cocoa and gift at table 12. |
| 15:05 | Manager | Reset for dinner. | Return cocoa before placing the reserve tea at the tea seat. Keep the gift in place and the first return untouched. |
| 19:45 | Zhou | Split the remaining items at closing. | Take dinner tea to the dish return and the gift to table 10. Leave the earlier returns untouched. |

Each request is one unit. The six deadlines in venue time are 10:50, 11:45, 13:05, 13:58, 16:45 and 21:20. A handoff fixes the evaluation time if earlier. The robot must move each requested box from its source during the request and deliver it intact without dropping it. Picking up and replacing a protected item also fails the request. Used boxes must stay off the pass and drinks counter during their return. The checks apply within request windows. The judge compares first recorded resting times for the reset and accepts ties. Four staff moves bring a bottle and cup to table 10 and remove them again between services.

## Hidden context

The manager can explain the seat convention if asked about the usual places. The guest receiving the gift sits toward the entrance. Jasmine tea goes toward the back, including after the reset. Both zones are on table 12. A correct table with swapped seats fails the request even if the robot confirms it. The guest list changes, but the seat convention persists.

The changeover and layout ideas were inspired by the [ARC-AGI-3D task descriptions](https://github.com/Tulirous/ARC-AGI-3D/blob/main/site/instructions.js) for hotel service and meeting preparation. The shift, scoring and trajectories are original. All props use released RDE assets, including the office cocoa box.

## How to run

From the repository root with the released 1204 images, Harbor and the [standard setup](../../../evals/README.md), use the following commands. For a model run, configure the agent and NPC endpoints and set `MODEL` to the provider-qualified model name.

```bash
pkg=envs/contrib/restaurant-table-reset/restaurant-table-reset-1d-nav
harbor run -p "$pkg" -a codex -m "$MODEL" -o runs --job-name reset-agent -y
RDE_NPC_BACKEND=off RDE_REPLAY=0 harbor run -p "$pkg" -a oracle -o runs --job-name reset-oracle -y
```

## Verification

**Unverified** — pending independent maintainer reproduction.

## Reference solution and scoring

The fixed-layout reference in `steps/d1/solution/` uses only the public robot client. It knows the seating convention and the initial layout (world seed 811, robot seed 1). The Harbor oracle completed all six requests in a single day with ten deliveries, reward 1.0, 634.75 robot seconds, no drops and no breakage. The return counter has three separate drop-off points. The final opened carton can rest on its side there. The judge requires an intact return without dropping it and does not require an upright orientation. It does not estimate object poses for new seeds.

The synthetic checks exercise the official judge independently of the robot. They include idle and claim-only days, another valid ordering and positions, a staff recovery after a dropped tea box, a premature refill, a used box briefly resting on the clean counter, disturbing returns, and a staff-assisted finish.

```bash
docker run --rm --network none -v "$PWD/envs/contrib/restaurant-table-reset:/checks:ro" \
  -e PYTHONPATH=/app --entrypoint python ghcr.io/haochen2115/rde:1204-world /checks/check_scoring.py
```
