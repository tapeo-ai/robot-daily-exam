# 评测：快速开始

这份文档只讲一件事：**在一台机器上，用你自己的模型地址和 key 跑考试，拿到分数。** 照着从上往下做就行。所有命令都在仓库根目录下执行。

考试跑在三个预构建的镜像里，所有机器上是同一份文件。机器上不构建、不下载素材、不装模拟器。

| 步骤 | 做什么 | 大约多久 |
|---|---|---|
| 1 | 装 Docker、uv、Harbor | 几分钟 |
| 2 | 拿到仓库、镜像文件、任务包 | 看网速 |
| 3 | `bash setup.sh` | 十几分钟到四十几分钟 |
| 4 | 跑一次真值自检（不需要任何模型） | 约 10 分钟 |
| 5 | 设好两个模型接口 | 几分钟 |
| 6 | 先跑单任务考试，再跑正式考试（都是一条 `harbor run`） | 单任务十几分钟到一小时；正式考试一天 1 到 3 小时，共 10 天 |
| 7 | 全部跑完后，`python evals/leaderboard.py` 出成绩表 | 几秒 |

## 1. 装三样东西

一台 Linux x64 的机器，不需要 GPU。最低 8 核、16 GB 内存，一次跑 1 场；推荐 16 核、32 GB。Docker 存镜像的盘要有 45 GB 以上的空闲。

内存按场所看（一场考试整机需要的内存，主要花在渲染容器上）：

| 场所 | 整机内存至少 | 渲染容器峰值 |
|---|---|---|
| `home` `office` `library` `restaurant`，以及 `mini` | 16 GB | 不到 10 GB |
| `hospital` | 20 GB | 约 10.3 GB |
| `supermarket` | 24 GB | 约 15.4 GB |

内存不够时渲染容器会被系统杀掉（Docker 显示退出码 137）。它会自动重启，这期间画不出来的彩色图退回 MuJoCo 的简单画法，并记进当天成绩的 `camera_fallbacks`；这个数不为 0 的那一天不算正常条件下的成绩。所以 16 GB 的机器不要跑医院和超市；32 GB 的机器跑超市时，不要同时再跑别的。

| 要装的 | 怎么装 | 装好后这样确认 |
|---|---|---|
| Docker（带 compose 插件） | 按 Docker 官方文档装 Docker Engine | `docker info` 和 `docker compose version` 都能输出 |
| uv | `curl -LsSf https://astral.sh/uv/install.sh \| sh`，或 `pip install uv` | `uv --version` |
| Harbor 0.20.0 | `uv tool install harbor==0.20.0` | `harbor --version` 输出 0.20.0 |

考试是在 Harbor 0.20.0 上验证的，请装这个版本。整个准备过程里需要联网的只有这一步。

## 2. 拿到三样东西

| 东西 | 大小 | 说明 |
|---|---|---|
| 这个仓库 | 很小 | `git clone` |
| 镜像文件 `rde-images-v2.tar` | 21.0 GB | Docker 的镜像包。**不要解压** |
| 任务包 `rde-envs-v2.tgz` | 不到 1 MB | 12 个正式考试和单任务考试的 Harbor 任务包，共 23 个 |

镜像文件和任务包是配套的（都是 v2），要一起用。拿到后先核对：

```bash
sha256sum rde-images-v2.tar rde-envs-v2.tgz
# 29cae9efe8dcf9261864d5fe07281eb24ec2772017212803f6e79e0c30e5648e  rde-images-v2.tar
# 03a24144503ff2a8305b111472223bd1139517c6bd6db3739ffd9dba23c74f08  rde-envs-v2.tgz
```
把这两个文件放进仓库目录最省事；放在别处也可以，下一步写路径。

## 3. 运行 setup.sh

两个文件都在仓库目录里：

```bash
cd robot-daily-exam
bash setup.sh
```

文件在别处：

```bash
bash setup.sh /路径/rde-images-v2.tar /路径/rde-envs-v2.tgz
```

它不联网，做两件事：把镜像文件加载进 Docker（等同于 `docker load`），把任务包解到 `envs/` 下。开头会检查第 1 步的三样东西在不在，缺哪样会直接说。已经做过的部分会跳过，所以可以重复运行。

| 你的情况 | 怎么做 |
|---|---|
| 已经自己 `docker load -i rde-images-v2.tar` 过了 | 照样运行 `bash setup.sh`，它发现镜像已在就不再加载 |
| 不小心把镜像文件解压了 | 解压出来的东西用不上，删掉，用原来的 tar 文件 |
| 用的是共享目录上别人准备好的那份仓库 | 任务包已经解在 `envs/` 里，**不用再解压**；镜像文件也在仓库目录里。你只需要在自己的机器上运行一次 `bash setup.sh`，把镜像加载进这台机器的 Docker（镜像装在每台机器自己的 Docker 里，没法共享）。之后大家的结果都写进同一个 `runs/` |

成功时会列出三个镜像（`rde-world:v2`、`rde-render:v2`、`rde-agent:v2`）和 `envs/` 下任务包的个数（23 个：六个场所各两种模式共 12 个，加单任务考试的 11 个），最后打印 `done`。

**以前装过 v1.1 的机器**：v1.1 的镜像和 v2 的镜像名字不同，可以并存，`setup.sh` 只管 v2。`envs/` 里如果还留着 v1.1 的任务包，先把它们挪走（例如挪到 `legacy/`，这个目录不进 git），否则 `setup.sh` 会以为任务包已经在了而不解压。v1.1 和 v2 的分数不能放在一起比，原因见文末「v2 和 v1.1 的区别」。

## 4. 真值自检

真值机器人是我们自己写的满分解法，不需要任何模型和 key。先跑它，确认这台机器没问题：

```bash
RDE_GT=1 RDE_NPC_BACKEND=off harbor run -p envs/examples/rdev3-mini-1d-nav -a oracle \
  --agent-timeout-multiplier 6 -o runs --job-name gt_mini -y
```

约 10 分钟。看结果：

```bash
cat runs/gt_mini/*/steps/d1/verifier/reward.json
```

`"done_rule": 1, "requests": 1, "camera_fallbacks": 0` 就是通过。同一个目录下应该还有一条自动生成的回放视频 `runs/gt_mini/*/steps/d1/artifacts/world/d1/film/replay.mp4`（见第 7 步）。

## 5. 准备两个模型接口

一场考试里有两个模型在被调用，各要一个接口。规则只有一条：**谁发请求，谁决定接口格式。**

| 角色 | 谁在调它 | 接口格式 | 你要设的环境变量 |
|---|---|---|---|
| NPC（场所里的人） | 我们的代码 | chat completions（固定） | `RDE_NPC_BASE_URL`、`RDE_NPC_API_KEY`、`RDE_NPC_MODEL` |
| 考生，用 `claude-code` | Claude Code | Anthropic Messages | `ANTHROPIC_BASE_URL`、`ANTHROPIC_API_KEY` |
| 考生，用 `codex` | Codex | OpenAI Responses | `OPENAI_BASE_URL`、`OPENAI_API_KEY` |

也就是说：

1. **NPC**：准备一个 deepseek-v4.1-flash 的 chat completions 接口。所有人都用这个模型，成绩才可比。
2. **考生**：选一个框架，按它的格式准备你的模型接口。用 Claude Code 就要 Anthropic 格式的地址，用 Codex 就要 OpenAI Responses 格式的地址。只跑一个框架就只准备那一个。

考生模型的名字走命令行的 `-m`。考生模型必须支持工具调用（function calling）。

**用 Codex 时的一处处理**：Harbor 默认把你的地址当作 OpenAI 官方来配置 Codex，Codex 就会使用只有官方服务器才有的"远程压缩历史"功能，在别的服务上会报 `Error running remote compact task`，一天跑到约一小时就断掉。任务包里已经处理：地址不是 `api.openai.com` 时，把它声明成 Codex 的一个自定义提供方（Codex 改用本地压缩），并把请求失败的重试次数调到 20。想用 Harbor 的原样配置，设 `RDE_CODEX_NATIVE=1`。

考生拿到的相机图片是 640×480：彩色图是 JPEG（质量 90），深度图是 16 位 PNG（毫米）。图片不会自动进入模型的上下文，看哪些、看多少由考生自己决定。

**地址怎么写**：都写到接口路径之前。以阿里云 DashScope 为例，同一个 key 三种接口都有：

| 接口 | 实际请求的路径 | 环境变量里填的地址 |
|---|---|---|
| chat completions（NPC） | `/compatible-mode/v1/chat/completions` | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| Responses（Codex） | `/compatible-mode/v1/responses` | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| Anthropic（Claude Code） | `/apps/anthropic/v1/messages` | `https://dashscope.aliyuncs.com/apps/anthropic` |

设 NPC：

```bash
export RDE_NPC_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
export RDE_NPC_API_KEY=<key>
export RDE_NPC_MODEL=deepseek-v4.1-flash
```

`RDE_NPC_MODEL` 填的是这个模型在你的地址上的名字。各家服务的叫法可能不一样（大小写、后缀），按你那边的实际名字填；不设时默认是 `deepseek-v4.1-flash`。

设考生，二选一：

```bash
export ANTHROPIC_BASE_URL=<你的模型的 Anthropic 接口地址> ANTHROPIC_API_KEY=<key>     # 用 claude-code
export OPENAI_BASE_URL=<你的模型的 Responses 接口地址> OPENAI_API_KEY=<key>           # 用 codex
```

key 只从环境变量读，不写进任何文件。NPC 的地址和 key 只进世界容器；考生模型的 key 由 Harbor 交给考生框架。

**地址、key 或格式给错了会怎样**：考试开始时，任务包会对两个模型各发一次很小的请求。地址、key、模型名不对，或者接口不是要求的那种格式，考试当场停下，不会带着一个调不通的模型往下跑。原因写在 `runs/<运行名>/*/steps/d1/` 下的日志里（考生给错看 `agent/` 和 `verifier/test-stdout.txt`；NPC 给错时环境启动失败，Harbor 会直接报出来）。

## 6. 跑考试

考试就是一条 Harbor 命令：`-p` 选任务包，`-a` 选考生框架，`-m` 是考生模型名，结果写到 `runs/<运行名>/`。

### 先跑单任务考试（mini）

`mini` 只有一件事，用来确认你的模型接口能跑通。它是家的第 1 天截出来的：早上 7:45，元让机器人把口香糖"放回它该在的地方"，带一条没人说过的规矩。

```bash
harbor run -p envs/examples/rdev3-mini-1d-nav -a claude-code -m <模型名> -o runs --job-name <运行名> -y
```

用 Codex 就把 `-a claude-code` 换成 `-a codex`。`mini` 的成绩不算正式成绩。

任务包里还有另外几个单任务考试，都只有 1 天，成绩都不算正式成绩：

| 任务包 | 内容 |
|---|---|
| `rdev3-mini-1d-nav`、`rdev3-mini-1d-motors` | 上面这道题，默认机器人 Galaxea R1 Pro（`envs/examples/` 里的就是 nav 这一个） |
| `rdev3-mini-v2-1d-nav` | 第二道单任务题：把 Qing 的铁剂药瓶从餐桌一端拿到靠前门的另一端 |
| `rdev3-mini-1d-nav-<机器人>`、`rdev3-mini-v2-1d-nav-<机器人>` | 同样两道题，换一台机器人：`vega1`（Dexmate Vega-1）、`g1`（Unitree G1，双足，Dex3 三指手）、`mobile_aloha`（Mobile ALOHA）、`franka_mobile`（Franka Mobile） |

换机器人时接口不变（`step`、`observe`、`go_to`、`move_eef`…），区别写在 `kinematics.json` 和当天的任务说明里。真值机器人在 `mini-v2` 上五台都是 1/1；在 `mini` 上 R1 Pro、Mobile ALOHA、Franka Mobile 是 1/1，Vega-1 和 G1 是 0/1（手够不到或夹不稳，不是机器的问题）。正式考试只有 R1 Pro。

### 正式考试

```bash
harbor run -p envs/rdev3-home-10d-nav -a claude-code -m <模型名> -o runs --job-name <运行名> -y
```

任务包的名字是 `rdev3-<场所>-10d-<模式>`，共 12 个：

| | 可选值 |
|---|---|
| 场所 | `home` `office` `library` `hospital` `restaurant` `supermarket` |
| 模式 | `nav` / `motors` |

每个场所连考 10 天，每天是同样的 10 件事。两种模式的区别：

| 模式 | 多给考生的 | 留给考生自己做的 |
|---|---|---|
| `nav` | `go_to()`：底盘走到地图上的一个位姿；`move_eef()`：一只手移到一个位置；`localize()`：定位 | 找到东西在哪、什么时候合夹爪、用多大力、放在哪、有没有拿稳 |
| `motors` | 无 | 上面这些，加上自己定位、自己规划路径、自己算手臂怎么动 |

**一个模型的完整成绩**是六个场所各一场，也就是六条命令：

```bash
for v in home office library hospital restaurant supermarket; do
  harbor run -p envs/rdev3-$v-10d-nav -a claude-code -m <模型名> -o runs --job-name <你的名字>_${v}_nav_cc_<模型名> -y
done
```

先跑 `nav`；`nav` 是 0 分的模型不用再跑 `motors`。

**运行名**（`--job-name`）只能用小写字母、数字、`_` 和 `-`，不能和已有的重名。建议写上谁跑的、场所、模式、框架、模型，多个人的结果放到一起时好分辨。

**资源**：一场考试约占 8 核（一半用在渲染），内存见第 1 步的表。16 核 32 GB 的机器可以同时跑 2 场（开两个终端各跑一条命令），8 核 16 GB 的机器一次跑 1 场，且不跑医院和超市。一天约 1 到 3 小时，10 天的考试要跑一到两天，建议放在 `tmux` 或 `nohup` 里。第一次在一台机器上跑某个场所时要编译场景（超市约 10 分钟），之后会存下来。

## 7. 看结果，出成绩表

每场考试的结果在 `runs/<运行名>/` 下。某一场每天的分数：

```bash
cat runs/<运行名>/*/steps/d*/verifier/reward.json
```

| 字段 | 含义 |
|---|---|
| `done_rule` / `requests` | 按世界最终状态判，这一天的事做成了几件 |
| `reward` | 完成率 |
| `npc_completion` | 场所里的人认为做成的比例 |
| `npc_satisfaction` | 人的满意度，0 到 1 |
| `drops` / `breaks` | 掉落、打碎的次数 |
| `camera_fallbacks` | 这一天有几张彩色图不是 Blender 画的，而是退回了 MuJoCo 的简单画法（渲染容器被杀，多半是内存不够）。不为 0 的那一天不是正常条件下的成绩，成绩表里会标 `fb<N>` |

### 每天的回放视频

每天考完会自动多出一条预览视频，只用来看和排查问题，和分数无关：

```
runs/<运行名>/*/steps/d<k>/artifacts/world/d<k>/film/replay.mp4     视频（640×480）
runs/<运行名>/*/steps/d<k>/artifacts/world/d<k>/film/replay.json    计划画几帧、实际画了几帧、收尾用了多久
```

- 六个场所在普通的 `harbor run` 里都会自动生成，考完不用另外跑任何命令。
- 画的是机器人用手干活的片段：拿起、搬运、放下、掉落前后。画质和机器人的相机图相同。
- 它由画相机图的那个渲染容器在空闲时顺手画，相机请求永远优先，考生拿到的图不受影响。
- 大场所一帧要好几秒，画不过来时会自动少画，所以图书馆、医院、超市的视频帧数少一些、看起来跳。当天结束时最多再花 90 秒补画和编码，到点就截断。
- 画回放会让一天多花一点墙钟时间（真值机器人：单任务考试 8 → 9 分钟，图书馆一天 38 → 46 分钟），不占机器人时间，不影响分数。
- 不想要：`RDE_REPLAY=0`。收尾上限：`RDE_REPLAY_DAY_S`（秒，默认 90）。

全部跑完后，一条命令出成绩表：

```bash
python evals/leaderboard.py
```

每场考试一行，每一天一格，写的是"做成件数/总件数（满意度）"，不算平均。还没跑完的天显示 `..`，所以跑到一半也可以看。`images` 一列是这场考试用的镜像版本（`v1.1` 或 `v2`），两个版本的分数不要放在一起比。

| 用法 | 作用 |
|---|---|
| `python evals/leaderboard.py` | 读本仓库的 `runs/` |
| `python evals/leaderboard.py <目录1> <目录2>` | 把几个人、几台机器的 `runs/` 合成一张表 |
| `python evals/leaderboard.py --csv out.csv` | 另存一份每天一行的明细 |
| `python evals/leaderboard.py --gt` | 把真值机器人的运行也列出来 |

`runs/` 里各文件的含义见 [runs/README.md](../runs/README.md)。

## v2 和 v1.1 的区别

v2 是现在的版本。v1.1 的分数和 v2 **不可比**，用 v1.1 跑过的模型要在 v2 上重跑。用法没有变，仍然是 `bash setup.sh` 加一条 `harbor run`。

| 改动 | 说明 |
|---|---|
| 物理发散不再卡死一天 | v1.1 里物理求解偶尔发散后会在同一状态无限重试，那一天的机器人时间停住，后面的事都做不了。v2 里时间照常流逝，同一件东西连续发散 5 次就让它落到机器人旁边的地上（记一次掉落） |
| 收紧了几种白送的分 | 有些"规矩"类和完成条件类的判分，机器人什么都不做也能得分。v2 里必须真的做了才算 |
| 家里的杯子 | Yuan 书桌上有一道看不见的缝，杯子放上去会卡成歪的。已填平 |
| `scene3d.json` | 不再带物品的位置，物品在哪要考生自己看 |
| `camera_fallbacks` | 渲染容器出问题、彩色图退回简单画法的张数，现在写进每天的成绩，成绩表会标出来 |
| 每天的回放视频 | 自动生成，见第 7 步 |
| 换机器人 | 单任务考试可以换另外四台机器人，见第 6 步。正式考试仍然只有 R1 Pro |
