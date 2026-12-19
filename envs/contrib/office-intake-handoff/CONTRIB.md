# Office intake sorting and return handoff

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | office |
| Robot | Galaxea R1 Pro |
| Contributors | Xiao Cui, USTC · task design, implementation, reference solution and validation |

## What it is

The robot works one shift in the released Office scene. Sun asks it to sort two visually distinct boxes from a mixed intake batch. Later, Lin and Li ask it to move those same boxes again for outgoing pickup and vendor return. A dark blue box belongs to another route and stays at intake. The afternoon handoffs depend on where the robot left the boxes in the morning.

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 08:40 | Sun | Three small boxes are on the intake desk. The brown taped carton is Lin's print proof. Please stage it on the second-row hot desk for review. Leave the dark blue box at intake: it is outside this office's route. | Pick up the brown carton at intake and leave it upright on the second-row hot desk. |
| 09:05 | Sun | The cream box with the red-and-white ribbon at intake is a hardware sample for Li. Put it on Li's third-row desk. The dark blue box belongs to another route and stays at intake. | Pick up the sample box at intake and leave it upright on Li's desk. |
| 13:20 | Lin | I've finished reviewing the brown taped print-proof carton on the second-row hot desk. Take that same carton to the supply counter, the south end of the pantry counter, for the outgoing pickup. | Pick up the carton at the hot desk and leave it upright on the outgoing supply counter. |
| 15:45 | Li | I'm done with the cream hardware sample box with the red-and-white ribbon on my desk. Return that box to Ms. Sun's intake desk for the vendor. Keep the dark blue box at intake. The brown print-proof carton should still be on the outgoing supply counter. | Pick up the sample box from Li's desk and leave it upright at intake. The brown carton is at the outgoing counter and the dark blue box is at intake. |

Each request requires a physical pickup from the specified source and a stable placement at the destination. A pickup of the dark blue box during a request's scoring window invalidates that request.

## Hidden context

The scheduled messages describe the boxes, destinations and route restriction. The robot discovers the box locations and the distinct desk and counter surfaces through observation. The NPCs can answer questions about their handoffs.

## How to run

| | |
|---|---|
| Packages | `office-intake-handoff-1d-nav` (nav) |
| Images | Released `1204-agent`, `1204-world` and `1204-render` |
| Machine | Same requirements as the released Office nav exam |

Configure the agent and NPC model access as described in [the evaluation guide](../../../evals/README.md).

```bash
RDE_NPC_BACKEND=off harbor task start-env -p envs/contrib/office-intake-handoff/office-intake-handoff-1d-nav
harbor run -p envs/contrib/office-intake-handoff/office-intake-handoff-1d-nav -a codex -m openai/gpt-6.2-sol -o runs --job-name office-intake-handoff -y
```

## Verification

**Unverified.** Maintainers update this after reproducing the reference solution and checking the final release build.

## Reference solution and scoring

The Day 1 oracle is in [`steps/d1/solution/`](office-intake-handoff-1d-nav/steps/d1/solution/). It waits for each request and carries both boxes through all four handoffs using the released robot client. It uses fixed coordinates calibrated for this Office/nav world.

To reproduce the live dialogue check, configure the NPC endpoint in the environment and run this command from the repository root.

```bash
RDE_NPC_BACKEND=openai RDE_REPLAY=0 harbor run \
  -p envs/contrib/office-intake-handoff/office-intake-handoff-1d-nav \
  -a oracle -o runs --job-name office-reference -y
```

The author reproduced all four requests in one continuous Day 1 with the original initial state, world seed 821 and robot seed 1. The official verifier returned **4/4 (reward 1.00)** in 232.2 robot seconds, with zero drops and zero breaks. The current package used self-hosted `deepseek-v4.1-flash-1017-h20` as the simulated users. They accepted all four handoffs on the first attempt. The run also collected the final world summary. The original reference run with NPC calls disabled produced the same score.

A near miss is picking up the out-of-route dark blue box during a request and putting it back. The request must still earn no credit.
