# runs

每场考试的结果都写在这里，一场一个文件夹，名字就是运行名。这个文件夹里的内容不进 git。

```
runs/
  <运行名>/
    config.json                   这场考试的设置：任务包、框架、模型
    result.json                   汇总
    <任务包>__<随机串>/
      steps/d<k>/agent/           第 k 天考生框架的日志
      steps/d<k>/verifier/        第 k 天的分数 reward.json
      steps/d<k>/artifacts/       第 k 天世界的记录（对话、事件、相机画面）；world/d<k>/film/replay.mp4 是当天的回放视频
```

运行名就是 `harbor run` 的 `--job-name`。多个人、多台机器把结果写到同一个 `runs/` 时，在名字里写上自己的名字或机器名。

出成绩表：`python evals/leaderboard.py`，见 [evals/README.md](../evals/README.md) 第 7 步。
