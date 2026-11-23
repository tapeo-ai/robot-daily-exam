# 评测：快速开始

这份文档只讲一件事：**在一台机器上，用你自己的模型地址和 key 跑考试，拿到分数。** 照着从上往下做就行。所有命令都在仓库根目录下执行。

考试跑在三个预构建的镜像里，所有机器上是同一份文件。机器上不构建、不下载素材、不装模拟器。

| 步骤 | 做什么 | 大约多久 |
|---|---|---|
| 1 | 装 Docker、uv、Harbor | 几分钟 |
| 2 | 拿到仓库、镜像文件、任务包 | 看网速 |
| 3 | `bash setup.sh` | 十几分钟到四十几分钟 |
| 4 | 跑一次真值自检（不需要任何模型） | 14 分钟 |
| 5 | 设好两个模型接口 | 几分钟 |
| 6 | 先跑单任务考试，再跑正式考试（都是一条 `harbor run`） | 单任务十几分钟到一小时；正式考试一天 1 到 3 小时，共 10 天 |
| 7 | 全部跑完后，`python evals/leaderboard.py` 出成绩表 | 几秒 |

## 1. 装三样东西

一台 Linux x64 的机器，不需要 GPU。推荐 16 核、32 GB 内存，可以同时跑 2 场考试；最低 8 核、16 GB，一次跑 1 场，但这样的机器跑不了超市（场景最大，渲染容器会因内存不足被杀，Docker 显示退出码 137），超市至少要 32 GB 内存。Docker 存镜像的盘要有 40 GB 以上的空闲。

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
| 镜像文件 `rde-images-v1.1.tar` | 18.5 GB | Docker 的镜像包。**不要解压** |
| 任务包 `rde-envs-v1.1.tgz` | 不到 1 MB | 12 个正式考试和单任务考试的 Harbor 任务包 |

镜像文件和任务包是配套的（都是 v1.1），要一起用。把这两个文件放进仓库目录最省事；放在别处也可以，下一步写路径。

## 3. 运行 setup.sh

两个文件都在仓库目录里：

```bash
cd robot-daily-exam
bash setup.sh
```

文件在别处：

```bash
bash setup.sh /路径/rde-images-v1.1.tar /路径/rde-envs-v1.1.tgz
```

它不联网，做两件事：把镜像文件加载进 Docker（等同于 `docker load`），把任务包解到 `envs/` 下。开头会检查第 1 步的三样东西在不在，缺哪样会直接说。已经做过的部分会跳过，所以可以重复运行。

| 你的情况 | 怎么做 |
|---|---|
| 已经自己 `docker load -i rde-images-v1.1.tar` 过了 | 照样运行 `bash setup.sh`，它发现镜像已在就不再加载 |
| 不小心把镜像文件解压了 | 解压出来的东西用不上，删掉，用原来的 tar 文件 |
| 用的是共享目录上别人准备好的那份仓库 | 任务包已经解在 `envs/` 里，**不用再解压**；镜像文件也在仓库目录里。你只需要在自己的机器上运行一次 `bash setup.sh`，把镜像加载进这台机器的 Docker（镜像装在每台机器自己的 Docker 里，没法共享）。之后大家的结果都写进同一个 `runs/` |

成功时会列出三个镜像（`rde-world:v1.1`、`rde-render:v1`、`rde-agent:v1`）和 `envs/` 下任务包的个数（14 个：六个场所各两种模式共 12 个，加单任务考试的 2 个），最后打印 `done`。

## 4. 真值自检

真值机器人是我们自己写的满分解法，不需要任何模型和 key。先跑它，确认这台机器没问题：

```bash
RDE_GT=1 RDE_NPC_BACKEND=off harbor run -p envs/examples/rdev3-mini-1d-nav -a oracle \
  --agent-timeout-multiplier 6 -o runs --job-name gt_mini -y
```

约 14 分钟。看结果：

```bash
cat runs/gt_mini/*/steps/d1/verifier/reward.json
```

`"done_rule": 1, "requests": 1` 就是通过。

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

**资源**：一场考试约占 8 核（一半用在渲染）、10 GB 内存。16 核 32 GB 的机器建议同时跑 2 场（开两个终端各跑一条命令），8 核 16 GB 的机器一次跑 1 场，且不跑超市。一天约 1 到 3 小时，10 天的考试要跑一到两天，建议放在 `tmux` 或 `nohup` 里。第一次在一台机器上跑某个场所时要编译场景（超市约 10 分钟），之后会存下来。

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

全部跑完后，一条命令出成绩表：

```bash
python evals/leaderboard.py
```

每场考试一行，每一天一格，写的是"做成件数/总件数（满意度）"，不算平均。还没跑完的天显示 `..`，所以跑到一半也可以看。

| 用法 | 作用 |
|---|---|
| `python evals/leaderboard.py` | 读本仓库的 `runs/` |
| `python evals/leaderboard.py <目录1> <目录2>` | 把几个人、几台机器的 `runs/` 合成一张表 |
| `python evals/leaderboard.py --csv out.csv` | 另存一份每天一行的明细 |
| `python evals/leaderboard.py --gt` | 把真值机器人的运行也列出来 |

`runs/` 里各文件的含义见 [runs/README.md](../runs/README.md)。
