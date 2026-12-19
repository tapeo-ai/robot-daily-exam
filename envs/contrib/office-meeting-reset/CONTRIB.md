# A seat change during a design review

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | `office` |
| Robot | Galaxea R1 Pro (nav) |
| Contributors | Xiao Cui, USTC · task design, implementation, reference solution and validation |

## What it is

Sun coordinates a two-session design review. A sealed prototype and a guest gift share one meeting table with Li's personal box of cocoa. When the prototype goes out for inspection, Sun moves the guest into the vacated seat. The robot must remember which place is which, change the layout on a single surface, and send the items to different destinations after the review.

The seating idea draws on [ARC-AGI-3D's meeting-room scenario RF07-L3](https://github.com/Tulirous/ARC-AGI-3D/blob/main/site/instructions.js). The requests, inspection, seat change and scoring are original to this contribution. All objects, scenery and robot assets come from the released RDE office images.

## Subtasks

| Time | User | Request in brief | What counts as done |
|---|---|---|---|
| 08:35 | Sun | Set up the prototype | Carry the brown carton from Sun's desk to the north place by 09:07. Keep the gift on her desk. |
| 09:12 | Sun | Set out the guest gift | Carry the ribbon box from Sun's desk to the south place by 09:55. Leave the carton at north. |
| 10:40 | Lin | Hold the prototype for inspection | Carry it from north to the supply counter by 11:12. The gift stays at south. |
| 11:18 | Sun | Switch the guest's seat | Move the gift from south to north by 11:55. Leave the prototype on the supply counter. |
| 13:10 | Lin | Resume the review | Carry the prototype from the supply counter to south by 14:15. Keep the gift at north. |
| 15:55 | Li | Clear the two places | Carry the gift from north to Li's desk and the carton from south to the supply counter by 17:30. The gift must reach its destination first. |

The robot's shift instructions state that each box must stand on its original base at handoff. Each request is scored once. In its evaluation window, the requested items must avoid drops and finish upright. The cocoa box must remain on the table. Picking it up and putting it back fails that request, as does picking up the other kit when asked to leave it in place. These checks run from request issuance through handoff or the deadline, whichever comes first. They do not monitor gaps between requests. The final ordering check compares the first recorded resting times at the two destinations, with ties accepted by the released judge.

## Hidden context

The public navigation map shows two spots, A and B, at the east end of one table. It includes their coordinates and boundaries. The shift instructions do not assign the kits to those spots in advance. The agent can ask Sun which place is north, infer the directions from the map or use the blue cocoa box as a landmark. Later requests change the seating plan and use the same regions for pickup and delivery checks.

### How seat feedback works

Both spots and the rest of the table share one physical object. The venue reports the north place, the south place or the remaining tabletop to the simulated users. The two regions match the judge's coordinate boxes. Whole-table checks cover all three surfaces, so lifting and replacing a protected box still counts as moving it. The judge scores the last handoff up to the deadline independently of the user's reply.

## How to run

Use the [RDE setup](../../../evals/README.md) and released `1204-agent`, `1204-world` and `1204-render` images. From the repository root, run the one-day package with the simulated users' model configured and `MODEL` set to your Codex-compatible model:

```bash
base=envs/contrib/office-meeting-reset
task="$base/office-meeting-reset-1d-nav"
harbor run -p "$task" -a codex -m "$MODEL" -o runs --job-name meeting-agent -y
```

## Verification

**Unverified** — maintainers update this after release checks.

## Reference solution and scoring

The package's `steps/d1/solution/solve.sh` starts a fixed-layout controller. It uses the public robot client with calibrated map positions for the day-one layout (world seed 821). It knows the seat convention in advance. The controller tolerates a measured hand-position error of up to 4 cm and checks the gripper during each lift and carry. The reference checks physical feasibility, independently of an NPC's responses. Replay from the repository root:

```bash
base=envs/contrib/office-meeting-reset
task="$base/office-meeting-reset-1d-nav"
RDE_NPC_BACKEND=off RDE_REPLAY=0 harbor run -p "$task" -a oracle -o runs --job-name meeting-oracle -y
```

The author ran the same reference twice with robot seed 1 and replay disabled. Both runs completed four periods and seven transfers without a reset. Each scored 6/6 (reward 1.0) in 426.6 robot seconds, with no drops or breakages. The second run used self-hosted `deepseek-v4.1-flash-1017-h20` for the simulated users. They accepted all six handoffs on the first attempt. At the seat change, Sun saw the upright gift at the north place (3.328, −15.363) and confirmed the move from south to north.

To check the released scorer separately, use the same `base` and `task` shell variables:

```bash
docker run --rm --network none -e PYTHONPATH=/app \
  -v "$PWD/$base/check_scoring.py:/controls.py:ro" \
  -v "$PWD/$task/environment/world/world.yaml:/meeting.yaml:ro" \
  --entrypoint python ghcr.io/haochen2115/rde:1204-world /controls.py /meeting.yaml
```

The script checks how the released world and NPC code describe each seat, the gap and an earlier disputed handoff at (3.279, −15.347). It then scores 24 synthetic traces. Each bit represents one request in time order.

| Example | Result |
|---|---|
| Reference route, alternate placements or the earlier disputed north placement | 111111 |
| Idle day or claiming completion without moving anything | 000000 |
| Pick up and replace the gift during inspection | 110111 |
| Move the gift back to south or just outside north at the seat change | 111000 |
| Start the seat change at the wrong spot or touch the cocoa during the change | 111011 |
| Hand over a sideways carton at inspection, reopening and closing | 110100 |
| Reverse the two closing deliveries | 111110 |
| Drop the prototype at inspection and let staff recover it | 110111 |

The checks also cover request-time relocation on both valid routes and on an idle day. They assume tabletop contact when checking seat labels. The Harbor runs test physical manipulation separately.
