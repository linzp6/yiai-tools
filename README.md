# YiAI Tools

**一个插件包，调用你自己的 YiAI 网关生图和生成视频。** 在 DSH 和其他能读取 `SKILL.md` 的 Agent 客户端里直接说「画一张……」「把这张图改成……」或「生成一段……视频」，插件会调用 YiAI 对应接口，并把结果保存到本地。包内含两个独立技能：`yiai-image-gen`（图片 / GIF）和 `yiai-video-gen`（视频）。

- **图片模型**：GPT Image、Gemini 图片 / Nano Banana、Grok Imagine、Seedream
- **图片默认模型**：拉取当前 Key 可见的模型列表，再从中选择默认生图模型
- **DSH 配置面板**：在聊天输入框的工具栏内提供「生图配置」和「视频配置」按钮，新建对话也可用；可选择默认模型并保存默认参数。视频配置可按模型保存时长、分辨率、宽高比，只保存配置、不生成也不扣费
- **DSH 会话工作台**：每个会话有独立的「YiAI 工作台」标签页，可在无限画布上整理最近生成图和上传的参考图，多选、拖动、按顺序把参考图交给 YiAI 生成或改图；还能在参考图上涂抹标记，只重绘标出的局部区域
- **图片用法**：文生图、改图、局部遮罩重绘、GIF 动图、多参考图；本地图片和公网图片链接都可以
- **视频模型**：Seedance、MiniMax、HappyHorse；支持文生视频、首帧 / 尾帧 / 参考图图生视频
- **视频流程**：异步创建、自动轮询、下载并保存；中断后可用任务号恢复查询，不会重新创建
- **视频参数校验**：创建前按模型检查必填参数和官方取值；MiniMax H3 纯文本比例必填且不能为 `adaptive`，DSH 视频配置或命令行可保存/传入模型默认值
- **独立 / 共享配置**：生图和生视频可分别配置网关地址与 API Key；未配置独立值时继续回退到现有的共享配置
- **参数 / 批量**：图片支持 1K / 2K / 4K、比例、质量、透明背景、GIF，以及批量生成
- **安全**：付费前校验参数；可能已发出的创建请求绝不自动重发
- **网络**：自动使用 `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` 环境变量
- **安装**：DSH 有一个插件包；其他客户端复制两个技能文件夹即可

需要 Node.js 18 或更高版本，以及一个可以访问的 YiAI 网关。

## 快速开始

### 1. 安装插件

| 客户端 | 安装方式 |
| --- | --- |
| DSH | 在 DSH 的插件设置中打开「添加插件」，填入 `github:linzp6/yiai-tools`，安装后新开对话 |
| 其他支持 Agent Skills 的客户端 | 复制 `plugins/yiai-image-gen/skills/yiai-image-gen/` 和 `plugins/yiai-video-gen/skills/yiai-video-gen/` 两个文件夹到客户端的技能目录，新开对话 |
| 本地开发 | 在 DSH 的「添加插件」中选择本目录（包含 `package.json` 和 `dsh/` 的目录） |

复制技能文件夹时，目录名请保持 `yiai-image-gen` 和 `yiai-video-gen`。两个技能默认共享同一份凭据配置，也可以为生图或生视频单独配置网关地址和 API Key。脚本不需要第三方依赖，不需要执行 `npm install`。常见技能目录：

- DSH 用户级技能目录（不用插件包时）：`~/.dsh/skills/`
- 通用 Agent Skills 目录：`~/.agents/skills/`
- Claude Code、Codex、ZCode 等客户端请使用各自的技能目录说明

### 2. 准备 YiAI 网关和 API Key

你需要两样东西：

1. **YiAI 网关根地址**，例如 `https://yiai.example.com`；不要填 `/v1/images/generations` 这类具体接口地址。
2. **YiAI API Key**。Key 所在的分组需要开启图片生成权限，并且允许使用你要调用的图片模型。

第一次使用时，直接在对话里把这两个信息告诉 Agent：

> 我的 YiAI 网关是 https://yiai.example.com，Key 是 sk-xxxx。帮我画一张 16:9 的雨夜城市海报。

如果还没配置，Agent 会主动向你索要。它会把地址和 Key 保存在本机，不需要你手动运行命令。凭据只保存到：

```text
~/.yiai-image-gen/config.json
~/.yiai-image-gen/video-config.json
```

配置文件保存在本机并使用明文 JSON，POSIX 系统上权限设为 `0600`。默认情况下，两个技能共用 `config.json` 里的 `base_url` 和 `api_key`；也可以给生图或视频单独配置，独立值只覆盖对应的技能，未设置的 URL 或 Key 会按字段回退到共享值：

| 用途 | 环境变量（优先） | 配置文件（其次） |
| --- | --- | --- |
| 生图独立配置 | `YIAI_IMAGE_BASE_URL` / `YIAI_IMAGE_API_KEY` | `config.json` 的 `image_base_url` / `image_api_key` |
| 视频独立配置 | `YIAI_VIDEO_BASE_URL` / `YIAI_VIDEO_API_KEY` | `video-config.json` 的 `video_base_url` / `video_api_key` |
| 统一 / 回退配置 | 视频可继续回退到 `YIAI_IMAGE_BASE_URL` / `YIAI_IMAGE_API_KEY` | `config.json` 的 `base_url` / `api_key` |

- 生图取值顺序：`YIAI_IMAGE_*` 环境变量 → `config.json` 的 `image_*` → `config.json` 共享 `base_url` / `api_key`。
- 视频取值顺序：`YIAI_VIDEO_*` 环境变量 → `video-config.json` 的 `video_*` → `YIAI_IMAGE_*` 环境变量 → `config.json` 共享 `base_url` / `api_key`。
- URL 和 Key 各自按上述顺序取值；例如只配置了独立 URL，Key 仍可使用共享 Key。
- `--get-config` 会显示当前生效值来自环境变量、独立配置还是共享配置（Key 只显示脱敏值）。Key 只发送到你配置的 YiAI 网关，不会打印在命令输出、日志或任务记录里。请只在可信的对话中提供 Key。视频默认模型单独保存在 `~/.yiai-image-gen/video-config.json`。DSH 面板保存的默认模型和默认生图参数也写入共享文件；默认参数位于 `generation_defaults` 字段，按模型档位保存。

想自己运行命令时，也可以手动设置：

```powershell
# 统一 / 共享配置：没有独立配置时生图和视频都使用它
node "<技能目录>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"

# 只给生图设置独立配置（覆盖共享 URL / Key）
node "<技能目录>/scripts/generate.mjs" --set-image-base-url "https://image.example.com"
node "<技能目录>/scripts/generate.mjs" --set-image-key "<YOUR_IMAGE_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --clear-image-credentials  # 清除后回退到共享配置

# 只给视频设置独立配置（在视频技能目录运行）
node "<视频技能目录>/scripts/generate.mjs" --set-video-base-url "https://video.example.com"
node "<视频技能目录>/scripts/generate.mjs" --set-video-key "<YOUR_VIDEO_API_KEY>"
node "<视频技能目录>/scripts/generate.mjs" --clear-video-credentials  # 清除后回退到共享配置

node "<技能目录>/scripts/generate.mjs" --get-config
```

`<技能目录>` 是包含 `SKILL.md` 的目录。也可以不保存 Key，改用环境变量（`YIAI_IMAGE_*` 继续可用；视频也可单独使用 `YIAI_VIDEO_BASE_URL` / `YIAI_VIDEO_API_KEY`）：

```text
YIAI_IMAGE_BASE_URL=https://yiai.example.com
YIAI_IMAGE_API_KEY=sk-...
```

使用 HTTP 地址也能连接自托管网关，但 API Key 会明文传输，CLI 会提示你优先使用 HTTPS。

生图和视频的技能脚本都支持共享的 `--set-base-url` / `--set-key`，以及各自的独立配置命令；视频默认模型和默认参数可在 DSH「视频配置」中设置，或由视频技能的 `--choose-model` 单独选择。

### 3. 图片：选择默认生图模型

配置好网关地址和 API Key 后，先拉取当前 Key 可见的图片模型，再选择一个默认模型。

在 DSH 中，聊天输入框的工具栏内还有「生图配置」按钮，新建对话时也能看到。这个按钮会打开配置弹窗，从当前 `/v1/models` 中列出图片模型；你可以在里面选择默认模型，并设置比例/分辨率或精确尺寸、质量、背景和输出格式。点击保存后，默认值会在跨会话的新生成中生效；之后每次生成时明确指定的参数仍然优先，改图不会自动套用。参数默认值按模型档位保存：GPT Image、Grok Imagine 和通用模式各有自己的默认值。如果使用列表之外的自定义模型别名，仍可像以前一样用 `--set-model` 设为默认；需要手动指定档位时，由 Agent 在请求里使用 `--profile`。模型选择旁有「拉取最新模型」按钮，点击可重新读取当前 `/v1/models`。旁边的「视频配置」按钮是独立的视频面板，不影响这里的图片默认值；用法见下文视频章节。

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

### 4. 图片：直接说需求

不需要记参数。新开对话后直接描述即可，例如：

```text
画一张 16:9 的雨夜城市海报，霓虹灯倒映在积水里。
把这张截图里的文字改成英文，排版不变。
用 Nano Banana 改这张图，保持人物样子不变。
用 Grok 画一张赛博朋克街道。
用 Seedream 做一张 4K 产品主图，参考我发的两张产品图。
```

Agent 会调用插件完成请求，最后把实际使用的模型、参数和图片的本地绝对路径告诉你。图片默认保存在当前工作区的 `yiai-image-gen` 目录；在 DSH 中，当前工作区就是该会话所属的工作区。

## 选哪个图片模型

下面只说明图片模型；视频模型以及视频默认模型的设置见「视频生成（yiai-video-gen）」。

没指定模型时使用已经选好的默认模型；首次使用建议先按“快速开始”的第 3 步拉取模型列表并选择。点名模型时按原模型名提交，不会自动换成别的模型。

可以先让 Agent 运行一次免费的模型列表查询：

```powershell
node "<技能目录>/scripts/generate.mjs" --list-models
```

它只查询你自己 YiAI 网关的 `/v1/models`，不会访问外部模型目录。

| 系列 | 常见模型名 | 插件如何处理 |
| --- | --- | --- |
| GPT Image | `gpt-image-2`、`gpt-image-*` | 支持 10 种常见比例和 1K/2K/4K 档位，自动换算成精确像素尺寸；支持质量、背景和输出格式；支持局部遮罩重绘；模型支持时可输出 GIF 动图，例如 `gpt-image-2.6-sunburst` |
| Gemini 图片 / Nano Banana | 名称包含 `gemini-` 和 `-image` 的模型，例如 `gemini-3-pro-image` | 使用通用模式；不会自动换算比例，需要时用 `--size` 明确指定 |
| Grok Imagine | `grok-imagine-image*`、`grok-imagine-edit` | 支持 13 种比例和 1K/2K，使用 Grok 接口的原生参数；改图最多 3 张参考图；支持局部遮罩重绘 |
| Seedream | `doubao-seedream-*`、`seedream-*` | 使用通用模式；不会自动换算比例，需要时用 `--size` 明确指定 |

Key 所在分组决定了哪些模型真正可用。模型列表里看不到、但你认为当前分组可用的模型，可以直接按精确模型 ID 请求。模型名是自定义别名、但实际属于 GPT Image 或 Grok Imagine 时，可以用 `--profile gpt-image` 或 `--profile grok` 明确指定档位。

Gemini、Seedream 以及未识别模型走通用模式：插件只提交你明确给出的公共字段，不承诺模型支持所有参数；具体以 YiAI 网关或上游返回为准。

## 图片参数速查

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
| `--mask <PNG 路径>` | 局部改图的 RGBA 遮罩；与第一张本地 `--image` 同尺寸，透明区域交给模型重绘，有 alpha 的白色区域保持不动；仅 `gpt-image` / `grok` 档位支持 |
| `--edit` | 声明改图；必须配合至少一个 `--image` |
| `--output-dir <目录>` | 指定图片保存位置；省略时保存在当前工作区的 `yiai-image-gen` |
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
- 只有明确指定 `--background transparent` 时才保留上游 PNG 的透明通道。未指定背景或背景为 `auto` / `opaque` 时，保存前会移除结果 PNG 里意外出现的 alpha，直接保留原始 RGB，不猜测底色、不重新生成；显式透明背景仍保存上游原图。新保存和用 `--retry-download` 恢复的结果都适用。
- 参考图只支持 PNG、JPEG、WebP，本地单文件最大 20MB，不接受内联 data URL 作为输入。`--mask` 只接受本地 PNG：8 位 RGBA、非隔行、宽高各自不超过 4096、文件不超过 20MB，且必须与第一张 `--image` 本地参考图尺寸完全一致。遮罩必须同时有透明（可修改）和已标记（受保护）区域；它只对应第一张参考图，其余参考图保持原来的顺序。CLI 会核对遮罩尺寸；本地第一张图可以搭配额外的 URL 参考图，输出仍使用其他参数指定的同步接口。
- 改图也可以混合使用本地文件和公网链接，建议由 Agent 按你的描述选择。

### 在 DSH 中使用 YiAI 工作台

打开任意对话，点击顶部的「YiAI 工作台」标签；中英文界面跟随 DSH 语言。工作台把设置、参考图和任务进度都放在当前会话内，不需要另开网页。

- **图库与画布**：左侧「最近生成」读取当前会话工作区的 `yiai-image-gen`（并兼容旧版工作区中的 `yiai-images`）、本会话上传的参考图，最多显示最近 240 张；不会读取其他工作区或用户 `Pictures` 目录中的图片。缩略图随「最近生成」区域宽度实时重排，拖动分隔条时列数随之变化，最窄仍保留一列；宽度会记住到本机浏览器。可以把图片加入画布，或直接加入参考图。画布支持点击 / Ctrl / ⌘ / Shift 多选、拖动图片、拖动空白平移、滚轮或按钮缩放；「适应全部」可把散落的图片放回可视区。点击缩略图右上角或画布图片标题栏的「下载」会打开保存位置选择，按原字节保存图片并提示保存结果；取消不会写入文件，工作区里的原文件不变。浏览器不支持文件保存选择器时改用普通浏览器下载。打开工作台时会隐藏宿主底部的聊天输入框，切回聊天等其他视图后自动恢复；工作台只通过右侧输入区提交生成和改图。
- **参考图**：可上传或从画布选图，仅支持单张不超过 20MB 的 PNG、JPEG 或 WebP，最多 32 张；GIF / AVIF 可以展示，但不能作为参考。右侧列表的编号就是发送顺序，可以上移、下移或移出。没有参考图时按文生图处理。
- **局部改图**：选择 GPT Image 或 Grok Imagine 后，在右侧点击「标注修改区域」，用画笔在第一张参考图上涂抹要重绘的位置；支持调整笔刷、擦除、撤销、重做和清除。工作台只把白色涂抹区域作为可修改区域交给模型，其余像素受保护；真正的遮罩是与第一张参考图同尺寸的 8 位 RGBA PNG（透明 = 可改，不透明 = 保护原图），只接受最长边不超过 4096 像素的图片。白色半透明蒙层只用于标注；导出时会把涂抹区域写成透明 alpha=0，未涂抹区域写成不透明，避免遮罩方向颠倒。更换或移除第一张参考图会清除旧标注，避免把旧坐标用到另一张图上；改选不支持的模型、标记被全部擦除或撤销时都会阻止提交，不会悄悄降级为整图修改；如果要改回普通整图编辑，请先点「清除标记」。提交前先在当前页面生成并保存遮罩，再保存完整待确认请求；之后的「重新提交此请求」始终复用原请求里的遮罩快照，不会使用后来改动的涂抹。
- **明确提交才生成**：在右侧填写提示词并选择模型、参数和数量，再点击「提交生成」。每个数量都是一次独立付费请求，数量为 1–4，会按顺序发送；任务运行期间同一会话不能再次提交。提示词上限 16000 字符。空白选项沿用「生图配置」的默认值，改图不会套用文生图默认参数。
- **中断不重发**：提交后显示排队、请求已发出、已保存、被拒绝或状态未知等任务状态。已保存的图片会自动加入画布；重新查询或重新打开工作台只读任务记录，不会再次提交。宿主在执行中断开时会提示记录未完成，此时不要自动重发；可用 CLI 的 `--job-status` 检查记录，必要时用 `--retry-download` 免费恢复已生成的图片。每次提交先保存保护编号和原请求；响应丢失时只提供「重新提交此请求」，用同一编号和同样的请求复查，不会新建付费任务。只有宿主明确确认任务未创建才解除保护；网络失败或服务端异常会保留，不能自动换成新编号重试。
- **本地保存与边界**：生成的图片保存在当前会话工作区的 `yiai-image-gen`；即使工作区不可写，也不会改存到用户 `Pictures` 目录。画布布局、已加入画布的图片和当前待查任务保存在浏览器本地存储，并按会话隔离；「最近生成」区域宽度作为界面偏好保存在本机浏览器；待提交记录保存失败时不会发出付费请求。正在涂抹的草稿只保留在当前页面，刷新或切换会话后会丢失；已随待确认请求保存的遮罩快照则在提交前已写入本机任务存储，可在同一会话重试时复用。上传的参考图保存在本机 YiAI 配置目录的 `workbench/uploads/` 下；遮罩单独保存在同级的 `workbench/masks-v2/` 下，不进入图库或参考图列表，不跨会话共享。工作台使用本机 DSH 的已登录会话，不把 API Key 返回给前端；它不会替你自动重试、改模型或估算费用。

## 视频生成（yiai-video-gen）

视频技能位于 `plugins/yiai-video-gen/skills/yiai-video-gen/`，安装方式见上文。它默认和生图技能共用网关地址和 API Key，也可以用 `video-config.json` 或 `YIAI_VIDEO_*` 环境变量单独配置。视频默认模型和默认生成参数单独保存在 `~/.yiai-image-gen/video-config.json`，避免把图片默认模型误用到视频。新版 DSH 聊天输入框工具栏同时有「生图配置」和「视频配置」；视频配置只保存默认值，不会生成视频或扣费。其他智能体没有 DSH 面板，必须按下方参数表向用户说明并确认后再生成。

支持三个 provider（模型名由网关配置，下面是当前常见命名）：

| provider | 常见模型名 | 支持输入 |
| --- | --- | --- |
| Seedance | `doubao-seedance-*`、`seedance-*` | `--prompt`，可选首帧 / 尾帧 / 参考图 |
| MiniMax | `minimax-h3*`、`MiniMax-Hailuo-*` 等 | 必须提供 `--prompt`，可选首帧 / 尾帧 / 参考图 |
| HappyHorse | `happyhorse-*-t2v` / `-i2v` / `-r2v` | `t2v` 只接受文字；`i2v` 需要一张首帧；`r2v` 使用参考图，不能混入首帧；不支持尾帧 |

- 本地输入图片支持 PNG、JPEG、WebP，单个最大 20MB；也可以使用 `http(s)` 图片链接。CLI 会把本地图片转成 data URL 发给网关。
- 当前只支持提示词和图片输入；不支持参考视频、参考音频或 HappyHorse `video-edit` 模型。`happyhorse-*-video-edit` 不会出现在视频模型候选列表中。
- 自定义模型别名可以用 `--provider seedance|minimax|happyhorse` 明确协议。
- 视频技能同样支持共享的 `--set-base-url`、`--set-key`、`--get-config`；需要独立配置时使用 `--set-video-base-url`、`--set-video-key`，清除独立配置用 `--clear-video-credentials`。
- 官方参数文档：[MiniMax 接口概览 · 视频模型](https://platform.minimax.cn/docs/api-reference/api-overview#%E8%A7%86%E9%A2%91%E6%A8%A1%E5%9E%8B)、[MiniMax 创建视频生成任务 V2](https://platform.minimax.cn/docs/api-reference/video-generation-v2-create)、[MiniMax 视频生成指南](https://platform.minimax.cn/docs/guides/video-generation)、[Seedance 创建视频生成任务](https://ark.volcengine.com/region:cn-beijing/docs/create-video-generation-task-api)。

### 视频模型必填参数与官方取值

生成视频会扣费。选择模型后，先确认对应模型的必填项和取值，再运行生成命令。

**DSH 智能体**：如果用户已在聊天输入框工具栏的「视频配置」中为当前模型保存默认值，且本次没有要求改参数，可以直接使用这些默认值，但要如实报告生效参数。模型缺少必填默认值时，让用户在「视频配置」保存，或明确提供参数；不要擅自补值。

**其他智能体**：没有 DSH 视频配置面板。必须在对话里列出模型、必填参数、可选值、插件默认值（如有）和官方文档链接，得到用户明确确认后，才能用显式参数运行生成命令。

#### MiniMax H3 系列

官方当前列出 `MiniMax-H3`、`MiniMax-H3-Highspeed`、`MiniMax-H3-Lite`、`MiniMax-H3-Max` 四个模型，共用 content 协议，但参数上限不同：

| 模型 | 输出分辨率 | 时长（整数秒） | 额外约束 |
| --- | --- | --- | --- |
| `MiniMax-H3` | 768P / 2K | 4–15 | 纯文本比例必填且不能为 `adaptive` |
| `MiniMax-H3-Highspeed` | 480P / 768P | 4–15 | 同上 |
| `MiniMax-H3-Lite` | 480P / 768P | 4–15 | 同上；参考生视频不支持 `adaptive` |
| `MiniMax-H3-Max` | 480P / 768P | 5–15 | 同上；使用尾帧时必须同时提供首帧 |

- 必填：`model`、非空文本 `content`、`duration`、`resolution`；纯文本（t2va）还必须传具体 `ratio`。提示词最长 7000 字符。
- MiniMax H3 系列的时长、分辨率、纯文本比例**没有插件内置默认值**：必须在命令行传入，或使用 DSH「视频配置」为当前模型保存默认值；否则 CLI 会在发起付费请求前报错。
- 纯文本（t2va）可用比例：`16:9`、`4:3`、`1:1`、`3:4`、`9:16`、`21:9`，不能使用 `adaptive`。
- 图生视频（首帧/尾帧，i2va）的比例固定为 `adaptive`，传入具体比例不会生效；参考图生视频（r2va）可不传比例，但 H3-Lite 必须指定具体比例。
- 不能混用参考图（`--reference-image`）与首帧/尾帧（`--first-frame` / `--last-frame`）。首帧、尾帧各最多一张，参考图最多 9 张。
- 当前 CLI 未暴露 `generate_audio`（官方默认 `true`），保持上游默认。
- 旧版 `MiniMax-Hailuo-*` 仍兼容：插件默认 6 秒 / 768P，时长可选 6 或 10 秒，分辨率 768P / 1080P；旧模型能力以网关和上游为准。

#### Seedance

- 必填：`model` 和 `content`（`--prompt` 或至少一张输入图片）。插件默认 `duration=5`、`resolution=720p`、`ratio=adaptive`。
- 比例可选 `16:9`、`4:3`、`1:1`、`3:4`、`9:16`、`21:9`、`adaptive`，Seedance 2.x 默认 `adaptive`。
- 时长：Seedance 2.5 系列支持 4–30 秒或 `-1`（自动）；Seedance 2.0 系列支持 4–15 秒或 `-1`（自动）。官方文档说明 2.5 默认时长为 `-1`，本插件未配置时默认 5 秒，可在 DSH 视频配置中改。
- 分辨率：

  | 模型系列 | 可用分辨率 |
  | --- | --- |
  | Seedance 2.5（标准） | 480p / 720p / 1080p / 4k |
  | Seedance 2.5-flash | 480p / 720p |
  | Seedance 2.0（标准） | 480p / 720p / 1080p / 4k |
  | Seedance 2.0-fast / mini | 480p / 720p |
  | Seedance 1.0 及旧版别名 | 插件按 480p / 720p / 1080p 处理，实际以网关为准 |

- 当前 CLI 未暴露 `generate_audio`、`watermark`、`return_last_frame` 等可选字段，它们保持上游默认；不要自行伪装成已支持的 CLI 参数。

#### HappyHorse

- 必填：`model` 和 `input`（`--prompt` 或相应输入图片）；插件默认 5 秒 / 720P。
- `t2v` 只接受文字；`i2v` 需要且只能有一张首帧；`r2v` 需要参考图且不能混入首帧；不支持尾帧和 `video-edit`。
- 具体的时长、分辨率可用范围随模型和上游变化；DSH 视频配置允许按模型保存默认值，实际支持以上游为准。

### 在 DSH 中配置视频默认项

在 DSH 聊天输入框工具栏点击「视频配置」打开弹窗：

- 从当前 `/v1/models` 列出可见的视频模型；选择默认视频模型，并设置该模型的默认时长、分辨率和宽高比。
- MiniMax H3 系列的时长、分辨率、宽高比标为必填；未填写会阻止保存。面板中预填的只是建议值，只有点击保存后才会写入 `video-config.json`。
- 已保存但当前插件不支持的默认模型会保留在列表中并标记为不支持，不会被静默替换；选择当前支持的模型再保存即可更新默认模型。
- 保存时同时把所选模型设为默认视频模型；默认参数按精确模型分别保存，切换模型不会丢失其他模型的默认值。
- 面板按视频凭据（视频独立配置优先，否则回退到共享配置）读取模型列表和 `video-config.json`，不会生成视频、不会扣费；生成和查询仍由 Agent 调用 CLI 完成。
- 模型选择旁可点击「拉取最新模型」重新读取当前 `/v1/models`；`--get-config` 能看到已保存的默认参数。
- 旁边的「生图配置」按钮仍只配置图片，不受视频默认值影响。

### 选择视频默认模型

视频默认模型、视频默认参数和可选的视频独立凭据保存在 `~/.yiai-image-gen/video-config.json`（默认路径；配置目录可用 `YIAI_IMAGE_CONFIG_DIR` 覆盖）。默认模型和按模型保存的默认参数可在 DSH「视频配置」中设置，也可以用下面的 CLI。如果尚未选择，先运行：

```powershell
# 查看当前生效的视频凭据来源、视频默认模型和共享回退配置
node "<视频技能目录>/scripts/generate.mjs" --get-config

# 免费查看当前 Key 可见的三个 provider 模型
node "<视频技能目录>/scripts/generate.mjs" --list-models

# 把选中的精确模型 ID 保存为视频默认模型
node "<视频技能目录>/scripts/generate.mjs" --choose-model "doubao-seedance-2-0-260128"
```

- `--choose-model` 不带参数时只展示候选；带上模型 ID 时重新拉取列表并保存。
- 不在列表中的自定义别名可用 `--set-model "<模型名>"`，生成时可能需要显式 `--provider`。
- 模型是否真的可用仍取决于 Key 分组、模型白名单和上游配置；`/v1/models` 只表示可见性。
- 切换默认模型不会清掉其他模型已保存的默认参数。`--get-config` 会显示当前默认模型已保存的参数；`--dry-run` 会显示每个参数来自命令行、视频配置还是插件默认。
- `video-config.json` 的默认参数按精确模型保存，例如：

  ```json
  {
    "default_model": "minimax-h3",
    "generation_defaults": {
      "minimax-h3": { "duration": 5, "resolution": "2K", "aspect": "16:9" }
    }
  }
  ```

  手动编辑该文件时，仍要满足模型约束；推荐优先用 DSH 视频配置或 CLI 保存。

### 生成视频

默认行为是创建任务 → 轮询 → 下载保存。视频默认保存到 `~/Videos/yiai-video-gen`（不可写时回退到当前目录的 `yiai-videos`），命令会打印实际路径。

```powershell
# Seedance 文生视频（未指定时使用插件默认 5 秒 / 720p / adaptive）
node "<视频技能目录>/scripts/generate.mjs" --prompt "海浪拍打礁石，镜头缓慢推进" --model "doubao-seedance-2-0-260128" --duration 5 --resolution 720p --aspect 16:9

# MiniMax H3 文生视频：时长、分辨率、具体比例都必须确认（或已在 DSH 视频配置保存）
node "<视频技能目录>/scripts/generate.mjs" --prompt "海浪拍打礁石，镜头缓慢推进" --model "minimax-h3" --duration 5 --resolution 2K --aspect 16:9

# MiniMax H3 首帧图生视频：时长/分辨率仍确认；比例自动为 adaptive
node "<视频技能目录>/scripts/generate.mjs" --prompt "让人物缓慢转头" --first-frame "./first.png" --model "minimax-h3" --duration 5 --resolution 2K

# 首帧图生视频；HappyHorse 1.1 i2v 需要且只能有一张首帧
node "<视频技能目录>/scripts/generate.mjs" --prompt "让人物缓慢转头" --first-frame "./first.png" --model "happyhorse-1.1-i2v"

# 多参考图；MiniMax H3 Lite 的参考生视频必须传具体比例
node "<视频技能目录>/scripts/generate.mjs" --prompt "保持角色服装和场景风格" --reference-image "./style.png" --reference-image "https://example.com/ref.jpg" --model "minimax-h3" --duration 5 --resolution 2K --aspect 16:9

# 免费预览，不联网、不需要 API Key；会显示参数来源和模型必填项
node "<视频技能目录>/scripts/generate.mjs" --dry-run --prompt "海浪" --model "doubao-seedance-2-0-260128"
```

常用参数：

| 参数 | 说明 |
| --- | --- |
| `--prompt <text>` | 提示词；MiniMax 必需（H3 最长 7000 字符），Seedance / HappyHorse 可与图片二选一 |
| `--first-frame <path 或 url>` | 首帧图片，最多一张；MiniMax H3 Max 使用尾帧时必须同时提供 |
| `--last-frame <path 或 url>` | 尾帧图片，最多一张；HappyHorse 不支持 |
| `--reference-image <path 或 url>` | 参考图，最多 9 张，可重复；不能与 MiniMax 首帧/尾帧混用 |
| `--duration <秒>` | 视频时长；未指定时使用该模型视频配置默认，再回退插件默认；MiniMax H3 没有插件默认、必须配置或传入；Seedance 2.x 支持 `-1`（自动） |
| `--resolution <值>` | 分辨率；同样优先使用模型视频配置默认，再回退插件默认；MiniMax H3 必须配置或传入 |
| `--aspect <比例>` | 比例，例如 `16:9`、`9:16`、`adaptive`；MiniMax H3 纯文本必填具体比例且不能为 `adaptive`，图生视频按 `adaptive` 规则；Seedance 默认 `adaptive` |
| `--output-dir <目录>` | 指定视频保存位置 |
| `--submit-only` | 只创建任务并保存任务记录，立即返回 |
| `--job-status [任务号]` | 查看最近视频任务或指定任务，不联网、不重发 |
| `--resume <任务号>` | 继续查询已创建任务并下载，不会重新创建 |
| `--poll-interval-seconds` / `--max-wait-seconds` | 查询间隔（默认 5 秒） / 本次最长等待（默认 1800 秒） |

参数优先级：命令行显式值 > 视频配置中该精确模型的 `generation_defaults` > 插件内置默认（如有） > 官方模式规则。

| 模型 | 插件默认时长 | 插件默认分辨率 | 插件默认比例 |
| --- | --- | --- | --- |
| Seedance | 5 秒 | 720p | adaptive |
| MiniMax H3 系列 | 无（必须确认或配置；建议 5 秒） | 无（必须确认或配置） | 无（纯文本必须确认具体值） |
| MiniMax Hailuo | 6 秒 | 768P | 未指定 |
| HappyHorse | 5 秒 | 720P | 未指定 |

- 已确认的默认值会写入任务记录；用户明确指定时覆盖配置或插件默认值。不要把配置值或默认值说成用户本次指定值。
- `--dry-run` 会打印将要提交的 provider、模型、参数、参数来源（命令行 / 视频配置默认 / 插件默认 / 官方规则）、模型必填项和请求体；本地图片的 base64 会被省略。
- 视频创建会扣费；状态查询和下载是免费操作。CLI 不会自动重试可能已经发出的创建请求。输出带 `[NO-AUTO-RETRY]` 时，不要自行重新提交。
- 查询视频状态返回非 2xx（例如 HTTP 502）、网络错误或无法解析的响应时，CLI 会立即停止，把任务记录标记为 `query_failed` 并保留错误信息和 provider task ID；它不会继续轮询，也不会重新提交创建请求。之后用 `--resume <任务号>` 继续查询现成任务。
- 视频任务记录默认保存在 `~/.yiai-image-gen/video-jobs/`（不可写时回退到当前目录的 `.yiai-video-gen-jobs/`）。记录不保存 API Key、提示词正文或图片 base64，但会保存 provider task ID 和结果链接。
- 超时或被中断时，先用 `--job-status` 查看任务，再用 `--resume <任务号>` 继续；不要重新运行生成命令。只有明确处于未发出或已被网关拒绝的状态，才可以在修正问题后重新提交。
- `--submit-only` 适合客户端容易超时的长任务；提交后同样用 `--resume` 完成。DSH 中可在「视频配置」保存默认模型和参数；其他智能体仍需先确认显式参数。

## 费用与安全

- **费用**由你的 YiAI 网关、分组和上游渠道决定，插件不估算或显示价格；具体以你的 YiAI 控制台为准。
- **配置面板不付费**：DSH 的「生图配置」和「视频配置」只查询 `/v1/models` 并更新本地默认值，不会发起生图或视频请求，也不会扣费；实际生成仍由 Agent 调用 CLI 完成。
- **付费前校验**：缺少网关地址、API Key、参考图不合规、参数组合冲突、必填参数缺失或目录不可写时，不会发出生图或视频创建请求。视频参数会在创建前检查输入角色和 provider 约束，包括 MiniMax H3 必填时长/分辨率/纯文本具体比例、Seedance 模型分辨率/时长范围；对于内置档位无法确认的模型私有参数，以网关或上游的返回为准。
- **绝不自动重发**：请求一旦可能发出，失败后不会自动重试、换模型、换参数或换接口。输出里带有 `[NO-AUTO-RETRY]` 时，不要自行重新提交。
- **图片任务记录**：每次付费生图运行都会先打印 Job 号，并在发请求前写入 `~/.yiai-image-gen/jobs/`；如果该目录不可写，会改用当前目录的 `.yiai-image-gen-jobs/`。记录不包含 API Key、提示词正文或参考图片内容。
- **视频任务记录**：视频 CLI 会在创建前写入 `~/.yiai-image-gen/video-jobs/`（不可写时改用当前目录的 `.yiai-video-gen-jobs/`）。记录不包含 API Key、提示词正文或图片 base64，创建成功后会保存 provider task ID；查询和下载分别使用 `--job-status` / `--resume`。
- **中断后先查状态**：命令超时、被终端中断或结果不明时，先运行：

  ```powershell
  node "<技能目录>/scripts/generate.mjs" --job-status "<JOB_ID>"
  ```

  这个命令不联网。状态是 `sending`、`responded` 或 `unknown` 时，请求可能已经受理并计费，按可能已扣费处理。
- **图片下载失败可免费重下**：图片已生成但结果链接下载失败时，输出目录会保留 `.yiai-pending-*.json` 文件。用下面的命令只重新下载，不会重新生成：

  ```powershell
  node "<技能目录>/scripts/generate.mjs" --retry-download "<待下载记录路径>"
  ```

- **视频下载失败**：视频任务成功后下载失败，用 `--resume <任务号>` 重新查询并下载，不会重新创建任务；结果链接可能过期，应尽快保存。
- 批量请求收到 401、402、403 或 404 时，插件会停止提交剩余任务；这些状态通常影响同一个 Key 的全部请求。先修正 Key、余额、分组权限或模型可用性，再重新发起。
- 只有用户明确要求重试时才提交新的付费请求。命令行自身不会自动提交重复请求。

## 网络与代理

如果你的网络需要通过代理访问 YiAI，请在**启动 Agent 的环境**里设置标准的 HTTP 代理环境变量。插件会自动读取它们，并用于模型列表查询、图片和视频请求以及结果下载：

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

视频通常需要几分钟，默认轮询间隔 5 秒、本次最长等待 1800 秒。客户端容易超时的话，可以先 `--submit-only`，再用 `--resume <任务号>` 完成；无论哪种方式，都不要因为等待时间长而重新运行生成命令。视频任务的重启入口和状态记录见上文的视频生成章节。

- 客户端支持后台运行时，把付费命令放到后台并等待完成；不要因为等待时间较长就再次启动同一个请求。
- 如果客户端中断了命令，或者没有看到完整结果，先检查 `--job-status`，不要直接再次提交。
- 确认是“未发出（不会扣费）”的任务，才可以安全重试。
- 在只能写工作区的沙箱里，图片默认直接保存到当前目录下的 `yiai-image-gen`；该目录不可写时会在发出生图请求前报错，不会改存其他位置。图片任务记录默认在配置目录的 `jobs` 下，不可用时才回退到当前目录的 `.yiai-image-gen-jobs`；视频仍使用当前目录的 `yiai-videos` 和 `.yiai-video-gen-jobs`。运行时会打印任务记录或视频的实际位置。配置文件和 API Key 仍需要写入用户家目录，如果保存 Key 时提示无权限，请让客户端允许给配置命令授予写权限。

## 常见问题

- **装好插件后 Agent 没有使用它？** 新开一个对话，让客户端重新加载技能；确认安装的是 `yiai-tools` 插件包，并且 `yiai-image-gen` 和 `yiai-video-gen` 两个技能都存在，而不是只复制了其中一部分文件。
- **为什么要选择默认模型？** 插件可以拉取当前网关的模型列表；选一个默认模型后，以后不用每次在请求里写模型名，也避免拿一个当前网关没有的模型去生成。直接对 Agent 说“帮我选默认模型”，或运行 `--choose-model`。
- **怎么选择图片默认模型？** 在 DSH 聊天输入框的工具栏内点击「生图配置」选择并保存；也可以运行图片技能的 `--choose-model` 查看编号和模型 ID，再运行 `--choose-model "<编号或模型ID>"` 保存，或直接让 Agent 拉取列表让你选。视频默认模型在「视频配置」中单独选择，见“视频生成”章节。
- **提示缺少 YiAI 网关地址或 API Key？** 把网关根地址和 Key 发给 Agent，它会让插件保存；手动配置的命令见上文。
- **模型列表里没有我要的模型？** `/v1/models` 只反映当前 Key 的可见性。检查 Key 分组是否允许该模型、分组模型白名单、上游账号是否配置了该模型。
- **点名模型后请求被拒绝？** 说明该 Key 的分组或上游可能不支持这个模型；插件不会自动换模型。查看返回的 HTTP 状态和消息后再处理。
- **生成成功了，但报错说图片没保存？** 如果是结果链接下载失败，按提示用 `--retry-download` 处理；链接过期后重下可能失败，只能由用户明确决定是否重新生成。
- **为什么命令提示“不要重试”？** 请求可能已经被网关受理，重发可能产生第二次费用。先查看任务状态并让用户决定。
- **为什么报错 HTTP 403？** 常见原因是 API Key 所在分组没有开启图片生成；HTTP 404 通常是模型不在分组可见范围，或平台不支持图片接口。
- **为什么出现 ECONNRESET、ECONNREFUSED 或 ETIMEDOUT？** 先检查网关地址是否可以从当前网络访问。如果环境需要通过代理上网，确认运行 Agent 的环境里设置了 `HTTP_PROXY`、`HTTPS_PROXY` 和 `NO_PROXY`，并参考“网络与代理”。插件支持 HTTP(S) 代理，不支持 SOCKS 代理。
- **图片默认存到哪里？** 默认是当前工作区的 `yiai-image-gen`，DSH 中即当前会话所属工作区的 `yiai-image-gen`，不再是 `~/Pictures/yiai-image-gen`。可用 `--output-dir` 明确指定其他位置；默认目录不可写时不会静默改存。每次保存后都会打印绝对路径。
- **能生成 GIF 动图吗？** 模型支持时可以。例如 `gpt-image-2.6-sunburst`，使用 `--output-format gif`，并在提示词里描述动作和循环；DSH 配置面板的输出格式中也可以选择 `gif`。当前使用模型默认的帧数和帧间隔，不对外暴露帧数、帧间隔等 GIF 专属参数；其他模型是否支持以模型和网关的实际返回为准。
- **支持局部编辑吗？** GPT Image 2/2.5 继续使用透明 mask；GPT Image 2.6 在工作台中使用「标注编辑」，在图片上用红色笔迹标出要修改的区域，并通过 `image + markup + prompt` 提交。Grok Imagine 和其他模型不发送这两种局部标注路径。
- **遮罩改图后图片边缘发白或透明？** 这是上游返回了非遮罩语义的 alpha 通道：局部重绘只标记一小块区域，但返回 PNG 的整张图都可能带部分透明。0.6.8 起，未明确要求透明背景的结果在保存前只移除这个 alpha 通道，保留原有 RGB 像素，不需要重新生成；明确要求透明背景时不会被误处理。
- **可以同时生成很多张吗？** 可以。用 `--count` 重复同一提示词，或用 `--batch-inline` 提交多个提示词；单次调用最多 100 个任务，并发最大 8。每个任务独立计费。
- **怎么修改图片默认模型、默认生图参数或网关地址？** 在 DSH 聊天输入框的工具栏内点击「生图配置」可以同时更换默认模型和修改默认生图参数。也可以运行图片技能的 `--choose-model` 重新选择默认模型；不在模型列表里的自定义别名可用 `--set-model`。网关地址用 `--set-base-url` 修改共享值，或用 `--set-image-base-url` / `--set-image-key` 只给生图配置独立值；查看当前生效值及来源用 `--get-config`。视频默认模型和视频默认参数在「视频配置」中设置；视频凭据优先用 `--set-video-base-url` / `--set-video-key` / `YIAI_VIDEO_*` 独立配置，未配置时回退到共享配置。
- **视频支持哪些模型？** 当前支持 Seedance、MiniMax 和 HappyHorse 三个 provider；模型是否真正可用取决于 Key 分组、模型白名单和上游配置。`/v1/models` 里的其他视频模型（例如 Grok 视频）不会自动当作已支持模型。
- **为什么 DSH 里没有视频配置按钮？** DSH 聊天输入框工具栏在「生图配置」旁提供「视频配置」按钮。若没有出现，确认已在插件设置启用 `yiai-tools`，然后刷新页面或重启 DSH 并新开对话。
- **为什么 MiniMax H3 报缺少时长、分辨率或比例？** MiniMax H3 系列没有安全的插件默认值：时长和分辨率必填，纯文本比例必须是具体比例且不能为 `adaptive`。请在 DSH「视频配置」中为当前模型保存默认值，或在命令中显式传入 `--duration`、`--resolution`、`--aspect`；这是为了避免创建了必失败的任务。
- **Seedance 参数怎么确认？** Seedance 必须提供 `model` 和内容（提示词或图片）；可选分辨率、时长和比例按模型系列取值。插件默认 5 秒 / 720p / `adaptive`；2.5 系列支持 4–30 秒，2.0 系列支持 4–15 秒，2.0/2.5 都可用 `-1` 表示自动时长。Fast / Mini / Flash 只支持 480p / 720p。其他智能体应在生成前把实际取值和官方文档链接告知并征求确认。
- **视频任务超时或终端被关闭了怎么办？** 先运行视频技能的 `--job-status`，再对已创建的任务使用 `--resume <任务号>` 继续查询和下载；不要重新运行生成命令。路径和命令示例见“视频生成”章节。
- **视频保存到哪里？** 默认是 `~/Videos/yiai-video-gen`；不可写时回退到当前目录的 `yiai-videos`。每次下载完成后都会打印绝对路径。
- **能生成参考视频、参考音频或视频编辑吗？** 当前只支持提示词和图片（首帧 / 尾帧 / 参考图），不支持参考视频、参考音频和 HappyHorse `video-edit`。

## 命令行用法（图片高级）

视频命令示例见上面的“视频生成（yiai-video-gen）”章节。

```powershell
# 查看帮助和版本
node "<技能目录>/scripts/generate.mjs" --help
node "<技能目录>/scripts/generate.mjs" --version

# 配置
node "<技能目录>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --set-image-base-url "https://image.example.com"
node "<技能目录>/scripts/generate.mjs" --set-image-key "<YOUR_IMAGE_API_KEY>"
node "<技能目录>/scripts/generate.mjs" --clear-image-credentials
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
node "<技能目录>/scripts/generate.mjs" --edit --model gpt-image-2 --image "./room.png" --mask "./wall-mark.png" --prompt "只把白色标记的墙面换成浅蓝色"

# 批量
node "<技能目录>/scripts/generate.mjs" --prompt "同一提示词" --count 3 --concurrency 1
node "<技能目录>/scripts/generate.mjs" --batch-inline "第一条提示词" "第二条提示词" --concurrency 1

# 预览、任务记录和下载恢复
node "<技能目录>/scripts/generate.mjs" --prompt "预览请求" --aspect 16:9 --resolution 4K --dry-run
node "<技能目录>/scripts/generate.mjs" --job-status
node "<技能目录>/scripts/generate.mjs" --job-status "<JOB_ID>"
node "<技能目录>/scripts/generate.mjs" --retry-download "<PENDING_JSON>"
```

## 项目信息

- 版本：`0.6.13`
- 仓库：[linzp6/yiai-tools](https://github.com/linzp6/yiai-tools)
- 需要：Node.js 18+
- 许可证：LGPL-3.0-or-later
