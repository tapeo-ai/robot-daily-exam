# Evaluation suites

**Status: planned. Nothing here runs yet.** This file describes what the folder is for, so the interface can be reviewed before it is built. The reasoning is in [DESIGN.md](../DESIGN.md), sections 7 and 13.

The goal is one command that takes a model and returns a score:

1. download the task packages and the assets, once, into a local cache;
2. pull the simulator images;
3. generate a fresh verifier key for every run;
4. run the exams with [Harbor](https://github.com/laude-institute/harbor);
5. write one result file with the score and the cost.

## Suites

| Suite | What it runs | What it is for |
|---|---|---|
| `smoke` | One sub-task at the home scene | Checking that the machine is set up |
| `core` | Six exams, one day at each scene | The score of the first release |
| `long` | The same exams over many days | Whether the agent gets better from day to day. After the first release |

## What a run fixes and what it varies

| | |
|---|---|
| Varies | The model, the harness (any Harbor agent), the kit (how much ready-made software the agent gets) |
| Fixed for scores that count | The model that plays the people, the budgets written in each package, the network limited to the model's API, no prompt added to the task's instruction |

## What it will be built on

Harbor 0.20.0 already has the pieces. These flags exist in `harbor run`:

| Flag | Use here |
|---|---|
| `-p <path>` | Run a local package, as with the example in [envs/examples/](../envs/examples/) |
| `-d <name@version>`, `--repo <org/name or URL>` | Resolve a published dataset, from GitHub or Hugging Face |
| `-a <harness>`, `-m <model>`, `--ae KEY=VALUE` | The agent under test and its keys |
| `-k <n>` | Number of attempts. A candidate for running each exam several times; its exact behaviour is still to be checked |
| `-n <n>` | Exams in parallel. One exam takes about 20 CPU cores: 4 for the world, 16 for rendering |
| `-o <dir>`, `--job-name <name>` | Where the results go |
