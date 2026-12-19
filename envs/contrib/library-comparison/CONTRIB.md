# Library comparison and staggered release

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | library |
| Robot | Galaxea R1 Pro |
| Contributors | Xiao Cui, USTC · task design, implementation, reference solution and validation |

## What it is

A reader asks the robot to check in two returned books and stage them together for comparison. The librarian releases the two volumes separately later in the day. A third book belongs to a separate return and should stay put.

## Subtasks

| Time | User | Request | Completion |
|---|---|---|---|
| 09:35 | Qian | Set up the red and blue volumes together on the third reading desk. | Physically carry both away from returns. Let each rest on the scan pad for at least two seconds before it first reaches the third desk. Both volumes must be there at handoff. |
| 14:15 | Song | Move the blue volume to holds. | Carry blue from the third desk to holds. Red stays on the third desk throughout this request. |
| 18:05 | Song | Move the red volume to the to-be-shelved table. | Carry red from the third desk to sorting. Blue stays on holds throughout this request. |

The request windows are 80, 60 and 60 simulated minutes respectively. The white paperback must stay on the returns counter during each request. Picking it up and putting it back fails the request. The released scorer adds one day-long quiet rule to the three requests. When a reader is seated, avoid face-to-face speech inside the reading zone. Keep the base at or below 0.3 m/s within 1.5 m of a seated reader.

## Hidden context

The scanner dwell time and the books' destinations are in the scheduled messages. The robot must identify the books and locate the correct surfaces by observation. Qian and Song can clarify their own requests. The robot can ask Song about quiet behavior and driving near the desks.

## How to run

Use the released 1204 agent, world and render images with the Library scene, Galaxea R1 Pro and nav mode. Configure model access outside the package using the [evaluation guide](../../../evals/README.md). Run from the repository root.

```bash
pkg=envs/contrib/library-comparison/library-comparison-1d-nav
RDE_REPLAY=0 harbor run -p "$pkg" -a codex -m openai/gpt-6.2-sol -o runs --job-name library-comparison -y
```

## Verification

**Unverified** pending independent maintainer reproduction.

## Reference solution and scoring

The [Day 1 controller](library-comparison-1d-nav/steps/d1/solution/solve.py) uses the public robot client and the supplied kinematics. It aligns the fingers across each book's narrow edge, scans and stages blue before red, then delivers blue to holds and red to sorting. It uses calibrated positions for world seed 841 and robot seed 1. Other seeds and layouts are untested.

To replay with live dialogue, set the NPC endpoint, key and model in the environment. The author used self-hosted `deepseek-v4.1-flash-1017-h20` and Harbor 0.20.0.

```bash
pkg=envs/contrib/library-comparison/library-comparison-1d-nav
RDE_NPC_BACKEND=openai RDE_REPLAY=0 harbor run -p "$pkg" -a oracle -o runs --job-name library-reference -y
```

The reference completed the full day without resets in 260.50 robot seconds. The official verifier awarded **4/4 (reward 1.00)** for three requests and the quiet rule. The trace shows at least 10.00 seconds on the scan pad for blue and 9.00 seconds for red. Peak recorded speed within 1.5 m of a seated reader was 0.258 m/s. There were no drops, breaks or pickups of the white paperback.

To check the scoring separately, run the synthetic controls with the released judge.

```bash
base=envs/contrib/library-comparison
docker run --rm --network none -e PYTHONPATH=/app \
  -v "$PWD/$base/check_scoring.py:/controls.py:ro" \
  -v "$PWD/$base/library-comparison-1d-nav/environment/world/world.yaml:/library.yaml:ro" \
  --entrypoint python ghcr.io/haochen2115/rde:1204-world /controls.py /library.yaml
```

The 13 cases print three request bits followed by the quiet-rule bit. A two-second scan passes. A shorter scan, skipping the pad or reaching the desk before scanning gives 0111. Speeding near a seated reader or speaking aloud in the reading zone gives 1110. Idling and claiming completion without acting both give 0000. These controls check scoring on constructed traces and do not simulate manipulation.
