# runs

Every exam writes its results here, one folder per run, named after the job. Nothing in this folder is in git.

```
runs/
  <job name>/
    config.json                   the settings of this exam: package, harness, model
    result.json                   the summary
    <package>__<random string>/
      steps/d<k>/agent/           day k: the logs of the agent's harness
      steps/d<k>/verifier/        day k: the score, reward.json
      steps/d<k>/artifacts/       day k: the world's records (conversations, events, camera images);
                                  world/d<k>/film/replay.mp4 is the day's replay video
```

The job name is the `--job-name` of `harbor run`. When several people or machines write into the same `runs/`, put your name or the machine's name into it.

A run directory can contain the agent's own model key. Before you give one to anyone, run `bash evals/redact_runs.sh runs/<job name>`.

To print the table: `python evals/leaderboard.py`; see step 7 of [evals/README.md](../evals/README.md).
