# Library comparison and staggered release

| | |
|---|---|
| Stage | runnable |
| Kind | subtasks in an existing scene |
| Scene | library |
| Robot | Galaxea R1 Pro |
| Contributors | Xiao Cui, USTC |

## What it is

A reader asks the robot to check in two returned books and stage them together for comparison. The librarian releases the two volumes separately later in the day. A third book belongs to a separate return and should stay put.

| Time | User | Request | Completion |
|---|---|---|---|
| 09:35 | Qian | Set up the red and blue volumes together on the third reading desk. | Physically carry both away from returns. Let each rest on the scan pad for at least two seconds before it first reaches the third desk. Both volumes must be there at handoff. |
| 14:15 | Song | Move the blue volume to holds. | Carry blue from the third desk to holds. Red stays on the third desk throughout this request. |
| 18:05 | Song | Move the red volume to the to-be-shelved table. | Carry red from the third desk to sorting. Blue stays on holds throughout this request. |

The white paperback must stay on the returns counter during each request.

## Hidden context

The scanner dwell time and the books' destinations are in the scheduled messages. The robot must identify the books and locate the correct surfaces by observation. Qian and Song can clarify their own requests.

## How to run

Uses the released v1204 Library assets and the original Library nav interface. Configure the NPC model as `deepseek-v4.1-flash-1017-h20` with API settings supplied outside the package.

```bash
RDE_NPC_BACKEND=off harbor task start-env -p rde-library-comparison-1d-nav
harbor run -p rde-library-comparison-1d-nav -a codex -m openai/gpt-6.2-sol -o runs --job-name library-comparison -y
```
