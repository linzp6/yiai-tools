# YiAI Image Gen

**一个插件，调用你自己的 YiAI 网关生图。** 在 DSH 和其他能读取 `SKILL.md` 的 Agent 客户端里直接说「画一张……」「把这张图改成……」，插件会按照模型档位组装参数，调用 YiAI 的图片接口，并把图片保存到本地。

- **模型**：GPT Image、Gemini 图片 / Nano Banana、Grok Imagine、Seedream
- **默认模型**：拉取当前 Key 可见的模型列表，再从中选择默认生图模型
- **DSH 配置面板**：在聊天输入框的工具栏内提供「生图配置」按钮，新建对话也可用；可选择默认模型、比例/分辨率或精确尺寸、质量、背景和输出格式
- **用法**：文生图、改图、GIF 动图、多参考图；本地图片和公网图片链接都可以
- **参数**：1K / 2K / 4K、比例、质量、透明背景、输出格式（模型支持时可输出 GIF；具体支持情况取决于模型和网关）
- **批量**：一次生成多张，或者一次提交多个提示词
- **安全**：付费前校验参数；可能已发出的请求绝不自动重发
- **恢复**：中断后可以查任务状态，图片下载失败可以免费重下
- **网络**：自动使用 `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` 环境变量
- **安装**：DSH 有一个插件包；其他客户端复制技能文件夹即可

需要 Node.js 18 或更高版本，以及一个可以访问的 YiAI 网关。

## 快速开始

### 1. 安装插件

| 客户端 | 安装方式 |
| --- | --- |
| DSH | 在 DSH 的插件设置中打开「添加插件」，填入 `github:linzp6/yiai-image-gen`，安装后新开对话 |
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

如果还没配置，Agent 会主动向你索要。它会把地址和 Key 保存在本机，不需要你手动运行命令。Key 只保存到：

```text
~/.yiai-image-gen/config.json
```

配置文件保存在本机并使用明文 JSON，POSIX 系统上权限设为 `0600`。Key 只发送到你配置的 YiAI 网关，不会打印在命令输出、日志或任务记录里。请只在可信的对话中提供 Key。DSH 面板保存的默认模型和默认生图参数也写入这个文件；默认参数位于 `generation_defaults` 字段，按模型档位保存。

想自己运行命令时，也可以手动设置：

```powershell
node "<技能目录>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --get-config
```

`<技能目录>` 是包含 `SKILL.md` 的目录。也可以不保存 Key，改用环境变量：

```text
YIAI_IMAGE_BASE_URL=https://yiai.example.com
YIAI_IMAGE_API_KEY=sk-...
```

环境变量优先于配置文件。使用 HTTP 地址也能连接自托管网关，但 API Key 会明文传输，CLI 会提示你优先使用 HTTPS。

### 3. 选择默认生图模型

配置好网关地址和 API Key 后，先拉取当前 Key 可见的图片模型，再选择一个默认模型。

在 DSH 中，聊天输入框的工具栏内还有「生图配置」按钮，新建对话时也能看到。这个按钮会打开配置弹窗，从当前 `/v1/models` 中列出图片模型；你可以在里面选择默认模型，并设置比例/分辨率或精确尺寸、质量、背景和输出格式。点击保存后，默认值会在跨会话的新生成中生效；之后每次生成时明确指定的参数仍然优先，改图不会自动套用。参数默认值按模型档位保存：GPT Image、Grok Imagine 和通用模式各有自己的默认值。如果使用列表之外的自定义模型别名，仍可像以前一样用 `--set-model` 设为默认；需要手动指定档位时，由 Agent 在请求里使用 `--profile`。

也可以用下面的命令行方式选择默认模型。直接对 Agent 说：

> 帮我看看这个网关有哪些生图模型，我想选一个作为默认模型。

Agent 会运行 `--choose-model` 展示当前可见的图片模型，等你选定后再保存。也可以自己运行：

```powershell
# 拉取模型列表，查看可选的图片模型编号和当前默认模型
node "<技能目录>/scripts/generate.mjs" --choose-model

# 把选中的编号或模型 ID 保存为默认模型
node "<技能目录>/scripts/generate.mjs" --choose-model "gpt-image-2"
```

- `--choose-model` 不带参数时只显示模型列表；带编号或模型 ID 时会重新拉取列表并保存所选模型。
- 建议使用列表里显示的精确模型 ID，而不是编号，避免模型列表顺序变化。
- 如果列表为空，通常是 Key 所在分组没有开启图片生成，或者分组里没有可用图片模型；请检查分组、模型白名单和上游配置。
- 列表请求失败或连接异常时，先按“网络与代理”检查；插件不会用内置默认值代替用户选择。
- 之后想换默认模型，再运行 `--choose-model` 即可。只有要手动设置一个不在列表中的自定义模型别名时，才使用 `--set-model "<模型ID>"`。
- 用 `--get-config` 可以查看当前默认模型、配置来源和已保存的默认生图参数；默认参数会显示为 `Generation defaults`。在 DSH 面板里保存的值也可以这样确认。

### 4. 直接说需求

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

没指定模型时使用已经选好的默认模型；首次使用建议先按“快速开始”的第 3 步拉取模型列表并选择。点名模型时按原模型名提交，不会自动换成别的模型。

可以先让 Agent 运行一次免费的模型列表查询：

```powershell
node "<技能目录>/scripts/generate.mjs" --list-models
```

它只查询你自己 YiAI 网关的 `/v1/models`，不会访问外部模型目录。

| 系列 | 常见模型名 | 插件如何处理 |
| --- | --- | --- |
| GPT Image | `gpt-image-2`、`gpt-image-*` | 支持 10 种常见比例和 1K/2K/4K 档位，自动换算成精确像素尺寸；支持质量、背景和输出格式；模型支持时可输出 GIF 动图，例如 `gpt-image-2.6-sunburst` |
| Gemini 图片 / Nano Banana | 名称包含 `gemini-` 和 `-image` 的模型，例如 `gemini-3-pro-image` | 使用通用模式；不会自动换算比例，需要时用 `--size` 明确指定 |
| Grok Imagine | `grok-imagine-image*`、`grok-imagine-edit` | 支持 13 种比例和 1K/2K，使用 Grok 接口的原生参数；改图最多 3 张参考图 |
| Seedream | `doubao-seedream-*`、`seedream-*` | 使用通用模式；不会自动换算比例，需要时用 `--size` 明确指定 |

Key 所在分组决定了哪些模型真正可用。模型列表里看不到、但你认为当前分组可用的模型，可以直接按精确模型 ID 请求。模型名是自定义别名、但实际属于 GPT Image 或 Grok Imagine 时，可以用 `--profile gpt-image` 或 `--profile grok` 明确指定档位。

Gemini、Seedream 以及未识别模型走通用模式：插件只提交你明确给出的公共字段，不承诺模型支持所有参数；具体以 YiAI 网关或上游返回为准。

## 参数速查

一般不需要记这些参数，直接用自然语言说明就行。Agent 会转成插件参数。在 DSH 中，也可以把这些参数保存为默认值，不必每次在请求里重复指定；单次请求中明确指定的参数会覆盖默认值。

| 参数 | 说明 |
| --- | --- |
| `--aspect 16:9` | 比例。GPT Image 支持 10 种，Grok Imagine 支持 13 种；通用模式不换算 |
| `--resolution 2K` | 分辨率。GPT Image 支持 `1K`/`2K`/`4K`，Grok Imagine 支持 `1K`/`2K` |
| `--size 1024x1536` | 精确尺寸；不能与 `--aspect` 或 `--resolution` 一起用 |
| `--quality high` | 质量档位。GPT 档位允许 `auto`/`low`/`medium`/`high`/`xhigh`/`max`，实际是否支持取决于模型；通用模式按原值透传 |
| `--background transparent` | 背景；GPT Image 使用透明背景时会自动使用 PNG，或按你指定的 PNG/WebP 输出 |
| `--output-format png` | 输出格式：`png`、`jpeg`、`webp`；GPT Image 档位还可使用 `gif`（需要具体模型支持，如 `gpt-image-2.6-sunburst`） |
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

- DSH 面板保存的是插件级默认值，CLI 只在之后**新生成**且没有明确指定对应参数时套用；**改图不会自动套用**，请按原图或用户的明确要求处理。
- GPT Image 使用比例但没写分辨率时按 1K 处理；使用分辨率但没写比例时按 1:1 处理。两者都没写时不发送尺寸字段。
- Grok Imagine 只发送你明确指定的比例和分辨率；它不接受质量、背景、输出格式参数。
- 改图时如果没有特别要求新尺寸，不要额外加尺寸参数，让模型保留原图比例。
- 参考图只支持 PNG、JPEG、WebP，本地单文件最大 20MB；不支持 mask，也不接受内联 data URL 作为输入。
- 改图也可以混合使用本地文件和公网链接，建议由 Agent 按你的描述选择。

## 费用与安全

- **费用**由你的 YiAI 网关、分组和上游渠道决定，插件不估算或显示价格；具体以你的 YiAI 控制台为准。
- **配置面板不付费**：DSH 的「生图配置」只查询 `/v1/models` 并更新本地默认值，不会发起生图请求；实际生图仍由 Agent 调用 CLI 完成。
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

## 网络与代理

如果你的网络需要通过代理访问 YiAI，请在**启动 Agent 的环境**里设置标准的 HTTP 代理环境变量。插件会自动读取它们，并用于模型列表查询、生图请求和结果图片下载：

```text
HTTPS_PROXY=http://127.0.0.1:10809
HTTP_PROXY=http://127.0.0.1:10809
NO_PROXY=localhost,127.0.0.1
```

- HTTPS 网关使用 `HTTPS_PROXY`，HTTP 网关使用 `HTTP_PROXY`（也支持对应的小写变量名）。
- `NO_PROXY` 支持域名、子域名、后缀、端口和 IP 网段；命中的地址不经过代理。
- 支持 HTTP / HTTPS 代理，不支持 SOCKS 代理。
- 代理需要认证时，可以把用户名和密码放在代理 URL 中，例如 `http://user:pass@127.0.0.1:10809`。不要把代理凭据写进项目文件或发给 Agent。
- 访问 HTTPS 网关时，插件先通过代理建立 CONNECT 隧道，再做 TLS；API Key 不会作为代理认证信息发送给代理。
- 如果出现 `ECONNRESET`、`ECONNREFUSED`、`ETIMEDOUT` 等连接错误，先确认这些变量是在运行 Agent 的环境里设置的，并确认网关地址能从当前网络访问。可以运行 `--list-models` 测试连接；连接错误排查清楚前不要反复提交请求。

## 长任务与中断

图片通常需要几十秒到数分钟，4K、高质量或排队时可能更久。单个请求默认最长等待 600 秒。

- 客户端支持后台运行时，把付费命令放到后台并等待完成；不要因为等待时间较长就再次启动同一个请求。
- 如果客户端中断了命令，或者没有看到完整结果，先检查 `--job-status`，不要直接再次提交。
- 确认是“未发出（不会扣费）”的任务，才可以安全重试。
- 在只能写工作区的沙箱里，默认输出目录或任务目录可能不可写；此时插件会自动改用当前目录下的 `yiai-images` 和 `.yiai-image-gen-jobs`，并在运行时打印实际位置。配置文件和 API Key 仍需要写入用户家目录，如果保存 Key 时提示无权限，请让客户端允许给配置命令授予写权限。

## 常见问题

- **装好插件后 Agent 没有使用它？** 新开一个对话，让客户端重新加载技能；确认安装的是 `yiai-image-gen`，而不是只复制了其中一部分文件。
- **为什么要选择默认模型？** 插件可以拉取当前网关的模型列表；选一个默认模型后，以后不用每次在请求里写模型名，也避免拿一个当前网关没有的模型去生成。直接对 Agent 说“帮我选默认模型”，或运行 `--choose-model`。
- **怎么选择默认模型？** 在 DSH 聊天输入框的工具栏内点击「生图配置」选择并保存；也可以运行 `--choose-model` 查看编号和模型 ID，再运行 `--choose-model "<编号或模型ID>"` 保存，或直接让 Agent 拉取列表让你选。
- **提示缺少 YiAI 网关地址或 API Key？** 把网关根地址和 Key 发给 Agent，它会让插件保存；手动配置的命令见上文。
- **模型列表里没有我要的模型？** `/v1/models` 只反映当前 Key 的可见性。检查 Key 分组是否允许该模型、分组模型白名单、上游账号是否配置了该模型。
- **点名模型后请求被拒绝？** 说明该 Key 的分组或上游可能不支持这个模型；插件不会自动换模型。查看返回的 HTTP 状态和消息后再处理。
- **生成成功了，但报错说图片没保存？** 如果是结果链接下载失败，按提示用 `--retry-download` 处理；链接过期后重下可能失败，只能由用户明确决定是否重新生成。
- **为什么命令提示“不要重试”？** 请求可能已经被网关受理，重发可能产生第二次费用。先查看任务状态并让用户决定。
- **为什么报错 HTTP 403？** 常见原因是 API Key 所在分组没有开启图片生成；HTTP 404 通常是模型不在分组可见范围，或平台不支持图片接口。
- **为什么出现 ECONNRESET、ECONNREFUSED 或 ETIMEDOUT？** 先检查网关地址是否可以从当前网络访问。如果环境需要通过代理上网，确认运行 Agent 的环境里设置了 `HTTP_PROXY`、`HTTPS_PROXY` 和 `NO_PROXY`，并参考“网络与代理”。插件支持 HTTP(S) 代理，不支持 SOCKS 代理。
- **图片默认存到哪里？** 默认是 `~/Pictures/yiai-image-gen`；不可写时改存当前目录的 `yiai-images`。每次保存后都会打印绝对路径。
- **能生成 GIF 动图吗？** 模型支持时可以。例如 `gpt-image-2.6-sunburst`，使用 `--output-format gif`，并在提示词里描述动作和循环；DSH 配置面板的输出格式中也可以选择 `gif`。当前使用模型默认的帧数和帧间隔，不对外暴露帧数、帧间隔等 GIF 专属参数；其他模型是否支持以模型和网关的实际返回为准。
- **支持 mask、流式中间图、异步图片任务或 Midjourney 吗？** 当前版本不支持这些能力；它只调用 YiAI 的同步 Images API，并保存最终图片。
- **可以同时生成很多张吗？** 可以。用 `--count` 重复同一提示词，或用 `--batch-inline` 提交多个提示词；单次调用最多 100 个任务，并发最大 8。每个任务独立计费。
- **怎么修改默认模型、默认生图参数或网关地址？** 在 DSH 聊天输入框的工具栏内点击「生图配置」可以同时更换默认模型和修改默认生图参数。也可以运行 `--choose-model` 重新选择默认模型；不在模型列表里的自定义别名可用 `--set-model`。网关地址用 `--set-base-url`；查看当前默认模型、默认参数和网关地址用 `--get-config`。

## 命令行用法（高级）

```powershell
# 查看帮助和版本
node "<技能目录>/scripts/generate.mjs" --help
node "<技能目录>/scripts/generate.mjs" --version

# 配置
node "<技能目录>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --get-config
node "<技能目录>/scripts/generate.mjs" --config-path

# 拉取模型列表并选择默认模型
node "<技能目录>/scripts/generate.mjs" --choose-model
node "<技能目录>/scripts/generate.mjs" --choose-model "gpt-image-2"

# 手动指定不在模型列表里的自定义别名
node "<技能目录>/scripts/generate.mjs" --set-model "my-image-alias"

# 查询
node "<技能目录>/scripts/generate.mjs" --list-models
node "<技能目录>/scripts/generate.mjs" --self-test

# 文生图
node "<技能目录>/scripts/generate.mjs" --prompt "一只坐在窗边的橘猫" --aspect 16:9 --resolution 2K
node "<技能目录>/scripts/generate.mjs" --model gpt-image-2.6-sunburst --prompt "灯笼左右摆动后回到起点，平滑循环" --output-format gif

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

- **DSH**：在插件设置中移除旧版，再按上面的方式添加新版；安装后新开对话。新版会在聊天输入框的工具栏内提供「生图配置」按钮，新建对话也可用；如果没有出现，刷新页面或重启 DSH。
- **其他客户端**：用新版技能文件夹覆盖旧的 `yiai-image-gen` 文件夹，然后新开对话。
- 当前不支持插件自动更新。升级会保留已保存的网关地址、API Key 和默认生图参数；升级后可用 `--version` 确认版本，并用 `--get-config` 查看默认模型和默认参数。

## 项目信息

- 版本：`0.3.2`
- 仓库：[linzp6/yiai-image-gen](https://github.com/linzp6/yiai-image-gen)
- 需要：Node.js 18+
- 许可证：LGPL-3.0-or-later
