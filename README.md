# YiAI Image Gen

**一个插件，调用你自己的 YiAI 网关生图。** 在 DSH 和其他能读取 `SKILL.md` 的 Agent 客户端里直接说「画一张……」「把这张图改成……」，插件会按照模型档位组装参数，调用 YiAI 的图片接口，并把图片保存到本地。

- **模型**：GPT Image、Gemini 图片 / Nano Banana、Grok Imagine、Seedream
- **用法**：文生图、改图、多参考图；本地图片和公网图片链接都可以
- **参数**：1K / 2K / 4K、比例、质量、透明背景（具体支持情况取决于模型和网关）
- **批量**：一次生成多张，或者一次提交多个提示词
- **安全**：付费前校验参数；可能已发出的请求绝不自动重发
- **恢复**：中断后可以查任务状态，图片下载失败可以免费重下
- **安装**：DSH 有一个插件包；其他客户端复制技能文件夹即可

需要 Node.js 18 或更高版本，以及一个可以访问的 YiAI 网关。

## 快速开始

### 1. 安装插件

| 客户端 | 安装方式 |
| --- | --- |
| DSH | 在 DSH 的插件设置中打开「添加插件」，填入 `github:mars-Linzp/yiai-image-gen`，安装后新开对话 |
| 其他支持 Agent Skills 的客户端 | 复制 `plugins/yiai-image-gen/skills/yiai-image-gen/` 整个文件夹到客户端的技能目录，新开对话 |
| 本地开发 | 在 DSH 的「添加插件」中选择本目录（包含 `package.json` 和 `dsh/` 的目录） |

复制技能文件夹时，目录名请保持 `yiai-image-gen`。脚本不需要第三方依赖，不需要执行 `npm install`。常见技能目录：

- DSH 用户级技能目录（不用插件包时）：`~/.dsh/skills/`
- 通用 Agent Skills 目录：`~/.agents/skills/`
- Claude Code、Codex、ZCode 等客户端请使用各自的技能目录说明

### 2. 准备 YiAI 网关和 API Key

你需要两样东西：

1. **YiAI 网关根地址**，例如 `https://yiai.example.com`；不要填 `/v1/images/generations` 这类具体接口地址。
2. **YiAI API Key**。Key 所在的分组需要开启图片生成权限，并且允许使用你要调用的图片模型。

第一次使用时，直接在对话里把这两个信息告诉 Agent：

> 我的 YiAI 网关是 https://yiai.example.com，Key 是 sk-xxxx。帮我画一张 16:9 的雨夜城市海报。

如果还没配置，Agent 会主动向你索要素。它会把地址和 Key 保存在本机，不需要你手动运行命令。Key 只保存到：

```text
~/.yiai-image-gen/config.json
```

配置文件保存在本机并使用明文 JSON，POSIX 系统上权限设为 `0600`。Key 只发送到你配置的 YiAI 网关，不会打印在命令输出、日志或任务记录里。请只在可信的对话中提供 Key。

想自己运行命令时，也可以手动设置：

```powershell
node "<技能目录>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --get-config
node "<技能目录>/scripts/generate.mjs" --list-models
```

`<技能目录>` 是包含 `SKILL.md` 的目录。也可以不保存 Key，改用环境变量：

```text
YIAI_IMAGE_BASE_URL=https://yiai.example.com
YIAI_IMAGE_API_KEY=sk-...
```

环境变量优先于配置文件。使用 HTTP 地址也能连接自托管网关，但 API Key 会明文传输，CLI 会提示你优先使用 HTTPS。

### 3. 直接说需求

不需要记参数。新开对话后直接描述即可，例如：

```text
画一张 16:9 的雨夜城市海报，霓虹灯倒映在积水里。
把这张截图里的文字改成英文，排版不变。
用 Nano Banana 改这张图，保持人物样子不变。
用 Grok 画一张赛博朋克街道。
用 Seedream 做一张 4K 产品主图，参考我发的两张产品图。
```

Agent 会调用插件完成请求，最后把实际使用的模型、参数和图片的本地绝对路径告诉你。

## 选哪个模型

没指定模型时使用配置里的默认模型；没有配置时默认 `gpt-image-2`。点名模型时按原模型名提交，不会自动换成别的模型。

可以先让 Agent 运行一次免费的模型列表查询：

```powershell
node "<技能目录>/scripts/generate.mjs" --list-models
```

它只查询你自己 YiAI 网关的 `/v1/models`，不会访问外部模型目录。

| 系列 | 常见模型名 | 插件如何处理 |
| --- | --- | --- |
| GPT Image | `gpt-image-2`、`gpt-image-*` | 支持 10 种常见比例和 1K/2K/4K 档位，自动换算成精确像素尺寸；支持质量、背景和输出格式 |
| Gemini 图片 / Nano Banana | 名称包含 `gemini-` 和 `-image` 的模型，例如 `gemini-3-pro-image` | 使用通用模式；不会自动换算比例，需要时用 `--size` 明确指定 |
| Grok Imagine | `grok-imagine-image*`、`grok-imagine-edit` | 支持 13 种比例和 1K/2K，使用 Grok 接口的原生参数；改图最多 3 张参考图 |
| Seedream | `doubao-seedream-*`、`seedream-*` | 使用通用模式；不会自动换算比例，需要时用 `--size` 明确指定 |

Key 所在分组决定了哪些模型真正可用。模型列表里看不到、但你认为当前分组可用的模型，可以直接按精确模型 ID 请求。模型名是自定义别名、但实际属于 GPT Image 或 Grok Imagine 时，可以用 `--profile gpt-image` 或 `--profile grok` 明确指定档位。

Gemini、Seedream 以及未识别模型走通用模式：插件只提交你明确给出的公共字段，不承诺模型支持所有参数；具体以 YiAI 网关或上游返回为准。

## 参数速查

一般不需要记这些参数，直接用自然语言说明就行。Agent 会转成插件参数。

| 参数 | 说明 |
| --- | --- |
| `--aspect 16:9` | 比例。GPT Image 支持 10 种，Grok Imagine 支持 13 种；通用模式不换算 |
| `--resolution 2K` | 分辨率。GPT Image 支持 `1K`/`2K`/`4K`，Grok Imagine 支持 `1K`/`2K` |
| `--size 1024x1536` | 精确尺寸；不能与 `--aspect` 或 `--resolution` 一起用 |
| `--quality high` | 质量档位。GPT 档位允许 `auto`/`low`/`medium`/`high`/`xhigh`/`max`，实际是否支持取决于模型；通用模式按原值透传 |
| `--background transparent` | 背景；GPT Image 使用透明背景时会自动使用 PNG，或按你指定的 PNG/WebP 输出 |
| `--output-format png` | 输出格式：`png`、`jpeg`、`webp` |
| `--image <路径或 URL>` | 参考图；可以重复多次，用于改图 |
| `--edit` | 声明改图；必须配合至少一个 `--image` |
| `--output-dir <目录>` | 指定图片保存位置 |
| `--count 3` | 重复生成 3 次；每次都是独立请求 |
| `--batch-inline "p1" "p2"` | 一次提交多个不同提示词；不能和 `--count` 同时使用 |
| `--concurrency 2` | 批量并发数，默认 1，最大 8 |
| `--dry-run` | 免费预览将要发出的请求，不联网、不需要 Key |
| `--profile <档位>` | 手动指定 `gpt-image`、`grok` 或 `generic` |
| `--timeout-seconds 600` | 单个付费请求的等待时间，默认 600 秒 |

补充说明：

- GPT Image 使用比例但没写分辨率时按 1K 处理；使用分辨率但没写比例时按 1:1 处理。两者都没写时不发送尺寸字段。
- Grok Imagine 只发送你明确指定的比例和分辨率；它不接受质量、背景、输出格式参数。
- 改图时如果没有特别要求新尺寸，不要额外加尺寸参数，让模型保留原图比例。
- 参考图只支持 PNG、JPEG、WebP，本地单文件最大 20MB；不支持 mask，也不接受内联 data URL 作为输入。
- 改图也可以混合使用本地文件和公网链接，建议由 Agent 按你的描述选择。

## 费用与安全

- **费用**由你的 YiAI 网关、分组和上游渠道决定，插件不估算或显示价格；具体以你的 YiAI 控制台为准。
- **付费前校验**：缺少网关地址、API Key、参考图不合规、参数组合冲突或目录不可写时，不会发出生图请求。对于内置档位无法确认的模型私有参数，以网关或上游的返回为准。
- **绝不自动重发**：请求一旦可能发出，失败后不会自动重试、换模型、换参数或换接口。输出里带有 `[NO-AUTO-RETRY]` 时，不要自行重新提交。
- **任务记录**：每次付费运行都会先打印 Job 号，并在发请求前写入 `~/.yiai-image-gen/jobs/`；如果该目录不可写，会改用当前目录的 `.yiai-image-gen-jobs/`。记录不包含 API Key、提示词正文或参考图片内容。
- **中断后先查状态**：命令超时、被终端中断或结果不明时，先运行：

  ```powershell
  node "<技能目录>/scripts/generate.mjs" --job-status "<JOB_ID>"
  ```

  这个命令不联网。状态是 `sending`、`responded` 或 `unknown` 时，请求可能已经受理并计费，按可能已扣费处理。
- **下载失败可免费重下**：图片已生成但结果链接下载失败时，输出目录会保留 `.yiai-pending-*.json` 文件。用下面的命令只重新下载，不会重新生成：

  ```powershell
  node "<技能目录>/scripts/generate.mjs" --retry-download "<待下载记录路径>"
  ```

- 批量请求收到 401、402、403 或 404 时，插件会停止提交剩余任务；这些状态通常影响同一个 Key 的全部请求。先修正 Key、余额、分组权限或模型可用性，再重新发起。
- 只有用户明确要求重试时才提交新的付费请求。命令行自身不会自动提交重复请求。

## 长任务与中断

图片通常需要几十秒到数分钟，4K、高质量或排队时可能更久。单个请求默认最长等待 600 秒。

- 客户端支持后台运行时，把付费命令放到后台并等待完成；不要因为等待时间较长就再次启动同一个请求。
- 如果客户端中断了命令，或者没有看到完整结果，先检查 `--job-status`，不要直接再次提交。
- 确认是“未发出（不会扣费）”的任务，才可以安全重试。
- 在只能写工作区的沙箱里，默认输出目录或任务目录可能不可写；此时插件会自动改用当前目录下的 `yiai-images` 和 `.yiai-image-gen-jobs`，并在运行时打印实际位置。配置文件和 API Key 仍需要写入用户家目录，如果保存 Key 时提示无权限，请让客户端允许给配置命令授予写权限。

## 常见问题

- **装好插件后 Agent 没有使用它？** 新开一个对话，让客户端重新加载技能；确认安装的是 `yiai-image-gen`，而不是只复制了其中一部分文件。
- **提示缺少 YiAI 网关地址或 API Key？** 把网关根地址和 Key 发给 Agent，它会让插件保存；手动配置的命令见上文。
- **模型列表里没有我要的模型？** `/v1/models` 只反映当前 Key 的可见性。检查 Key 分组是否允许该模型、分组模型白名单、上游账号是否配置了该模型。
- **点名模型后请求被拒绝？** 说明该 Key 的分组或上游可能不支持这个模型；插件不会自动换模型。查看返回的 HTTP 状态和消息后再处理。
- **生成成功了，但报错说图片没保存？** 如果是结果链接下载失败，按提示用 `--retry-download` 处理；链接过期后重下可能失败，只能由用户明确决定是否重新生成。
- **为什么命令提示“不要重试”？** 请求可能已经被网关受理，重发可能产生第二次费用。先查看任务状态并让用户决定。
- **为什么报错 HTTP 403？** 常见原因是 API Key 所在分组没有开启图片生成；HTTP 404 通常是模型不在分组可见范围，或平台不支持图片接口。
- **图片默认存到哪里？** 默认是 `~/Pictures/yiai-image-gen`；不可写时改存当前目录的 `yiai-images`。每次保存后都会打印绝对路径。
- **支持 mask、流式中间图、异步图片任务或 Midjourney 吗？** 当前版本不支持这些能力；它只调用 YiAI 的同步 Images API，并保存最终图片。
- **可以同时生成很多张吗？** 可以。用 `--count` 重复同一提示词，或用 `--batch-inline` 提交多个提示词；单次调用最多 100 个任务，并发最大 8。每个任务独立计费。
- **怎么修改默认模型或网关地址？** 用 `--set-model`、`--set-base-url`；查看当前配置用 `--get-config`。

## 命令行用法（高级）

```powershell
# 查看帮助和版本
node "<技能目录>/scripts/generate.mjs" --help
node "<技能目录>/scripts/generate.mjs" --version

# 配置
node "<技能目录>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --set-model "gpt-image-2"
node "<技能目录>/scripts/generate.mjs" --get-config
node "<技能目录>/scripts/generate.mjs" --config-path

# 查询
node "<技能目录>/scripts/generate.mjs" --list-models
node "<技能目录>/scripts/generate.mjs" --self-test

# 文生图
node "<技能目录>/scripts/generate.mjs" --prompt "一只坐在窗边的橘猫" --aspect 16:9 --resolution 2K

# 改图和多参考图
node "<技能目录>/scripts/generate.mjs" --edit --image "./cat.png" --prompt "改成水彩画风格"
node "<技能目录>/scripts/generate.mjs" --edit --model gpt-image-2 --image "./person.png" --image "https://example.com/scene.jpg" --prompt "保持人物身份，合成到场景中"

# 批量
node "<技能目录>/scripts/generate.mjs" --prompt "同一提示词" --count 3 --concurrency 1
node "<技能目录>/scripts/generate.mjs" --batch-inline "第一条提示词" "第二条提示词" --concurrency 1

# 预览、任务记录和下载恢复
node "<技能目录>/scripts/generate.mjs" --prompt "预览请求" --aspect 16:9 --resolution 4K --dry-run
node "<技能目录>/scripts/generate.mjs" --job-status
node "<技能目录>/scripts/generate.mjs" --job-status "<JOB_ID>"
node "<技能目录>/scripts/generate.mjs" --retry-download "<PENDING_JSON>"
```

## 升级

- **DSH**：在插件设置中移除旧版，再按上面的方式添加新版；安装后新开对话。
- **其他客户端**：用新版技能文件夹覆盖旧的 `yiai-image-gen` 文件夹，然后新开对话。
- 当前不支持插件自动更新。升级后可用 `--version` 和 `--self-test` 确认版本。

## 项目信息

- 版本：`0.1.0`
- 仓库：[mars-Linzp/yiai-image-gen](https://github.com/mars-Linzp/yiai-image-gen)
- 需要：Node.js 18+
- 许可证：LGPL-3.0-or-later
