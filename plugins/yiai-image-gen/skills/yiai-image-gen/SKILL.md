---
name: yiai-image-gen
description: Generate or edit images through the user's self-hosted YiAI gateway with its Images API. Use for 文生图、改图、多张参考图、保存生成图片、选择 gpt-image / Gemini 图片 / Nano Banana / Grok Imagine / Seedream 模型、批量出图、检查中断任务或免费重下图片；requires Node.js 18+ and a YiAI gateway URL plus API key configured locally.
---

# YiAI 生图（yiai-image-gen）

这个技能通过本机 Node.js 调用用户自己的 YiAI 网关，使用其 Images API 生成或修改图片。它不依赖外部托管生图服务，也不要把用户的 API Key 发到 YiAI 网关以外的任何地方。

## 定位脚本

`<SKILL_DIR>` 是包含本 `SKILL.md` 的目录；脚本就在它下面。每次先把它解析为绝对路径，再运行：

```text
node "<SKILL_DIR>/scripts/generate.mjs" <参数>
```

不要假设固定安装路径，不要把脚本复制到别处运行。需要 Node.js 18 或更高版本。脚本文件名是 `generate.mjs`，它是配置、查询、生图和下载恢复的统一入口。

## 首次使用与配置

先运行只读检查 `--get-config`。如果它已经显示网关地址和 API Key，再运行免费的 `--list-models` 确认可见的图片模型。

```text
node "<SKILL_DIR>/scripts/generate.mjs" --get-config
node "<SKILL_DIR>/scripts/generate.mjs" --list-models
```

- 如果 `--get-config` 显示缺少 YiAI 网关地址或 API Key，请在对话里向用户一次说明需要两样东西：
  1. 用户自己的 YiAI 网关根地址（例如 `https://yiai.example.com`）；
  2. 该网关下、分组已开启图片生成权限的 API Key。
- 不要要求用户自己运行命令，也不要让用户先把 Key 写进文件或环境变量。
- 用户提供后，由你运行 `--set-base-url "<地址>"` 和 `--set-key "<KEY>"`，再运行 `--get-config` 和免费的 `--list-models` 验证，然后继续用户原来的生图请求，不要让用户重述需求。
- 如果只缺其中一项，只询问缺的那一项。`--get-config` 只显示脱敏 Key，绝不回显完整 Key。
- 不要把 Key 写进回复、进度消息、命令行输出摘要、项目文件、Git 提交或日志。用户把 Key 发在对话中会留在会话历史里，提醒用户只在可信对话中这样做。
- 不要直接打开、打印或解析配置目录下的文件；也不要用 `--set-key` 从文件、环境变量或别处读取 Key。只有用户在这个对话里明确提供时可以保存该 Key。
- 如果 `--get-config` 显示 Key 来自环境变量，继续使用它，不需要重新保存。
- 如果保存配置时客户端以目录不可写为由拒绝，请向用户说明需要让这条配置命令写入用户家目录下的 `~/.yiai-image-gen`，并在客户端允许后重试；不要把 Key 存到工作区，不要通过设置临时目录来绕过客户端沙箱。如果所在客户端无法授权，停止并说明需要一次有写权限的会话。
- 网关地址可以带路径前缀，末尾的 `/v1` 会自动规范化；不要填 `/v1/images/generations` 这类具体端点。使用 HTTP 地址会明文传输 Key，CLI 会提示；遇到这种情况提醒用户优先使用 HTTPS，但不要擅自修改地址。

## 选择模型

用户点名模型时，使用精确模型 ID，不替换成其他模型。需要确认可用性时先运行免费的 `--list-models`：

- 列表只表示该 Key 在 `/v1/models` 中可见，不代表分组一定已开启图片权限；以 `--list-models` 和实际请求为准。
- 用户只说了模型族而没有给 ID 时，从可见列表中选择对应图片模型：
  - GPT Image / Image 2 → `gpt-image-2`（或列表中明确的 GPT Image 型号）；
  - Gemini / Nano Banana → 列表中可见的 `gemini-*-image` 模型；
  - Grok Imagine → `grok-imagine-image`（或列表中可见的其他 `grok-imagine-*` 图片模型）；
  - Seedream → 列表中可见的 `doubao-seedream-*` 模型。
- 用户没有指定模型时，省略 `--model`，使用配置里的默认模型（未设置时为 `gpt-image-2`）。不要用 `--set-model` 改默认模型，除非用户明确要求长期更改。
- 如果用户点名的模型没有出现在列表中，不要默默换用其他模型；说明情况，必要时直接按用户给的精确 ID 请求，让网关给出真实错误。
- 一次请求失败后不要换模型、换档位或降低规格自动重试。不要编造模型价格、余额或额度；需要价格信息时让用户查看自己的 YiAI 控制台。

内置档位如下；不要给用户承诺超出下文的能力：

- **`gpt-image`**：识别 `gpt-image-*`。支持 `--aspect`（1:1、3:2、2:3、4:3、3:4、16:9、9:16、21:9、2:1、1:2）与 `--resolution`（1K、2K、4K），由 CLI 换算成精确 `size`；支持 `--quality`、`--background`、`--output-format`。`--background transparent` 需要 PNG 或 WebP（未指定输出格式时 CLI 会使用 PNG）。
- **`grok`**：识别 `grok-imagine`、`grok-imagine-edit`、`grok-imagine-image*`。支持 13 种 `--aspect` 和 1K/2K `--resolution`，CLI 写入 YiAI Grok 接口的 `aspect_ratio`/`resolution`；改图最多 3 张参考图。此档位不接受 `--quality`、`--background`、`--output-format`。
- **`generic`**：Gemini 图片、Seedream 和未识别模型走通用模式。它不换算 `--aspect`/`--resolution`，只提交显式的 `--size` 等公共字段；CLI 会提示能力未校验，实际是否支持由模型和网关决定。
- 如果用户的模型是自定义别名，但你确知它对应 GPT Image 或 Grok Imagine，可用 `--profile gpt-image` 或 `--profile grok` 明确指定档位；不要靠猜。

## 参数与请求

只加入用户明确提出的约束，不要自行补充质量、背景、输出格式或尺寸。

- 尺寸优先级：`--size <WxH|auto>` 与 `--aspect`/`--resolution` 互斥。使用 `--aspect` 时没给分辨率，GPT 档位按 1K 处理；使用 `--resolution` 时没给比例，GPT 档位按 1:1 处理。完全没给尺寸时不要添加尺寸字段。
- 改图且用户没有要求新比例时，不要添加 `--aspect`/`--resolution`/`--size`，让上游参考原图形状。
- `--quality`、`--background`、`--output-format` 只能传公共接口支持的值；不要发明模型私有字段。档位不支持时移除参数，不要改用 `generic` 来绕过能力检查，除非用户明确要原样透传并理解可能被拒。
- `--image <本地路径或公网 URL>` 支持 PNG、JPEG、WebP，单文件不超过 20MB；`--edit` 至少需要一个 `--image`，可以重复多次。不支持 mask 和内联 data URL 作为输入。
- 用户没有要求修改，只描述生成时，不要加 `--edit`。
- 付费运行前，参数组合不合法、目录不可写或缺少凭据时 CLI 会直接失败，不会发出请求。遇到预检错误，先修正参数或配置再提交；不要把它当作生图失败。
- 需要预览时使用 `--dry-run`：它不联网、不需要 Key，也不创建任务。不要在批量中为每一项分别运行 dry-run。

## 生成与改图

```text
node "<SKILL_DIR>/scripts/generate.mjs" --prompt "一只坐在窗边的橘猫" --aspect 16:9 --resolution 2K
node "<SKILL_DIR>/scripts/generate.mjs" --model gemini-3-pro-image --prompt "把海报文字改成英文" --edit --image "./poster.png"
node "<SKILL_DIR>/scripts/generate.mjs" --model gpt-image-2 --prompt "透明背景熊猫贴纸" --background transparent --output-format png
node "<SKILL_DIR>/scripts/generate.mjs" --prompt "雨夜霓虹城市海报" --size 1024x1536
```

生成和改图默认保存到 `~/Pictures/yiai-image-gen`；用户明确给了 `--output-dir` 时才使用该目录。结果会打印绝对路径，把真实路径报告给用户。不要为了绕过权限问题擅自加 `--output-dir`。

## 批量与多次结果

- 用户明确要 N 个相同结果时用 `--count N`，要多个不同提示词时用 `--batch-inline "提示词1" "提示词2"`。二者互斥。批量改图会让每一项共享同一组 `--image` 参考图。
- 一次批量用一个 CLI 进程提交，不要在循环里为每张图启动一次 Node。默认 `--concurrency 1`；只有用户要求并行或确认可以并行时才提高，最大 8。
- 每个任务都是独立的付费请求；`--count` 不会要求上游一次返回 N 张。一次调用最多 100 个任务。超过时拆成多次前先向用户说明任务数量和费用风险。
- 如果批量请求遇到 401、402、403、404，CLI 会停止调度剩余任务并把它们标为未发出。不要自动重新提交；先修复 Key、余额、分组权限或模型可用性。
- 用户没有要多个结果时不要自作主张加 `--count` 或批量。

## 任务记录、耗时与恢复

每个付费运行会先打印 `Job:` 和 `Task record:`，然后在发出任何生图请求前把任务记录写入磁盘。记录里不包含提示词正文、API Key 或参考图片内容。

- 单次请求最多等待 600 秒（CLI 可调，默认不要修改）。一张图可能需要几十秒到十分钟，批量更久。
- 客户端允许后台运行时，把付费命令放到后台，再等待它结束；不要因为等待久就重复启动相同请求。DSH 的 shell 超时后可能自动转后台，继续等该任务，不要再次提交。
- 如果命令被中断、超时、输出丢失或结果不清楚，不要重发。先运行：
  ```text
  node "<SKILL_DIR>/scripts/generate.mjs" --job-status <job-id>
  ```
  这个命令不联网、不花钱。记录中 `sending`/`responded`/`unknown` 表示可能已经受理，按可能已扣费处理；`not-sent` 表示请求没有发出。
- 客户端在启动 Node 之前就因网络权限、审批或沙箱拒绝命令时，这不属于 YiAI 错误，也不是模型限流；本次任务尚未到达网关。说明实际原因，不要自动修改客户端的权限或安全设置。
- 在只能写工作区的沙箱中，如果默认输出或任务目录不可写，CLI 会自动改存到当前目录下的 `yiai-images` / `.yiai-image-gen-jobs` 并打印路径。运行后报告实际路径；不要让用户关闭沙箱或使用全权限来绕过，除非用户自己决定并明确要求。
- 报告结果时不要隐瞒部分失败。对没有保存的任务明确说明状态未知或未发出。

## 付费安全与错误处理

CLI 对任何可能已经发出的生图请求都不会自动重试。

- 输出 `[NO-AUTO-RETRY]` 表示请求已发出或状态未知。不要自动重新运行同一命令、换模型、换参数或提交替代请求。向用户说明可能已经扣费，并报告 `--job-status` 的结果。
- 网关明确拒绝的 4xx 会显示 HTTP 状态和服务端消息；通常表示没有生成，但不要原样循环重试。先修正 Key、余额、分组权限、模型或参数，并让用户确认后再提交新的请求。
- 5xx、读取响应中断、超时和 2xx 但无法解析/没有图片，都按可能已扣费处理，不自动重发。
- 只有 CLI 明确标记“未发出（不会扣费）”时才可在用户原任务仍然成立的情况下重试一次；否则先询问用户。用户明确说“重试”或“再生成一次”后，也只提交一次新的付费请求，并把它当作新任务，不覆盖旧记录。
- 图片已生成但下载失败时，CLI 会保留 `*.json` 待下载记录。先运行：
  ```text
  node "<SKILL_DIR>/scripts/generate.mjs" --retry-download "<待下载记录路径>"
  ```
  它只下载，不创建新的生图请求；链接可能过期。不要用新的付费生成来替代下载恢复。
- 环境变量或命令行参数里的 Key 绝不能被打印、写入日志或任务记录。若错误消息可能带出敏感内容，只向用户概括类别和所需操作。

## 完成时怎么报告

- 报告实际使用的模型和档位，以及用户明确要求并被解析的尺寸/比例/分辨率（若已知）。不要报告未经查询的价格或余额。
- 报告每个成功结果的绝对保存路径；如果客户端支持，展示这些图片。
- 清楚列出失败或未保存的任务、对应 Job 号以及它们是未发出、被拒绝还是状态未知。`[NO-AUTO-RETRY]` 状态的请求不得被描述为“失败、可以随便重试”。
- 批量结果按请求数量汇总已保存和未保存数量；不要把只有部分成功的批次说成全部成功。
