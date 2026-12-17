# YiAI Image Gen

通过你自己部署的 **YiAI** 网关生成和修改图片的 Agent 技能插件。它给 DSH 和任何能读取 `SKILL.md` 的 Agent 客户端提供同一套能力：先用自然语言提出需求，Agent 调用本地 Node.js CLI，经 YiAI 的 Images API 出图，并把结果保存到本地。

本仓库是独立项目，不修改 YiAI 后端或前端，不是 YiAI 的 `.s2plugin` 宿主插件。它使用 YiAI 已经提供的以下接口：

- `GET /v1/models`
- `POST /v1/images/generations`
- `POST /v1/images/edits`

## 能力

- 保存 YiAI 网关地址、API Key 和默认模型；Key 只向该网关发送，不写进日志。
- 发现当前 Key 可见的图片模型，支持 GPT Image、Gemini 图片（Nano Banana）、Grok Imagine、Seedream。
- 文生图、改图、本地或公网参考图、多参考图。
- 1K/2K/4K 与比例换算（GPT Image、Grok Imagine）；公共质量、背景、输出格式字段。
- `--count` 重复生成；`--batch-inline` 多个不同提示词；批量改图共享参考图。
- 付费前预检；任务记录；中断状态查询；只有结果下载会自动重试，生成请求绝不会自动重发。
- 图片生成后下载失败时保留待下载记录，可只重下、不重新生成。
- DSH 插件包入口；其它客户端可直接复制技能目录。

## 环境要求

- Node.js 18 或更高版本。
- 一个可访问的 YiAI 网关根地址（推荐 HTTPS；自托管的 HTTP 地址可用，但 API Key 会明文传输并得到警告）和具有图片生成权限、模型可见的 API Key。
- Agent 客户端需要能执行本机命令；如果是 DSH，也可以按下面的方式安装为插件。

## 安装

### DeepSeek Harness（DSH）

把本仓库推送到你的 Git 服务后，可以在 DSH 的插件设置里通过仓库地址添加。本地开发时，在「添加插件」中选择本目录（包含 `package.json` 和 `dsh/` 的目录）。

安装后新开一个会话，让技能重新加载。安装由你决定；安装时 DSH 会把插件写入对应 profile，而本项目本身不会修改你的 DSH 配置。

### 通用 `SKILL.md` 客户端

把整个技能目录复制到客户端的技能目录：

```text
plugins/yiai-image-gen/skills/yiai-image-gen/
```

例如放到：

- `~/.agents/skills/yiai-image-gen/`（读取公共 Agent Skills 目录的客户端）
- `~/.dsh/skills/yiai-image-gen/`（不使用 DSH 插件包时的用户技能目录）

保持目录名为 `yiai-image-gen`，新开对话后生效。脚本没有第三方运行依赖，不需要执行 `npm install`。

## 首次使用

直接在对话里告诉 Agent 你的 YiAI 网关地址和 API Key（例如“用我的 YiAI 画……”）。Agent 会先运行只读检查；缺少配置时会向你要这两项，然后保存并验证，不需要你手敲命令。

手动使用 CLI 时：

```powershell
node "<SKILL_DIR>/scripts/generate.mjs" --set-base-url "https://yiai.example.com"
node "<SKILL_DIR>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
node "<SKILL_DIR>/scripts/generate.mjs" --get-config
node "<SKILL_DIR>/scripts/generate.mjs" --list-models
```

`<SKILL_DIR>` 是本技能目录。首次使用建议先用免费的 `--list-models` 确认当前 Key 能看到哪些图片模型。

请只在可信的对话中提供 Key。配置保存在用户家目录，POSIX 系统上权限为 `0600`：

```text
~/.yiai-image-gen/config.json
```

也可以不保存 Key，通过环境变量提供：

```text
YIAI_IMAGE_BASE_URL=https://yiai.example.com
YIAI_IMAGE_API_KEY=sk-...
```

环境变量优先于配置文件。`YIAI_IMAGE_CONFIG_DIR` 可以指定配置和任务记录的根目录，仅用于隔离环境；不要把它当作客户端沙箱的绕过方式。

## 常用命令

```text
# 文生图
node "<SKILL_DIR>/scripts/generate.mjs" --prompt "一只坐在窗边的橘猫" --aspect 16:9 --resolution 2K

# 改图
node "<SKILL_DIR>/scripts/generate.mjs" --edit --image "./cat.png" --prompt "改成水彩画风格"

# 改图 + 多参考图
node "<SKILL_DIR>/scripts/generate.mjs" --edit --model gpt-image-2 \
  --image "./person.png" --image "https://example.com/scene.jpg" --prompt "让人物保持身份，合成到场景中"

# 透明背景
node "<SKILL_DIR>/scripts/generate.mjs" --prompt "透明背景的熊猫贴纸" --background transparent --output-format png

# 批量
node "<SKILL_DIR>/scripts/generate.mjs" --prompt "同一提示词" --count 3 --concurrency 2
node "<SKILL_DIR>/scripts/generate.mjs" --batch-inline "第一条提示词" "第二条提示词" --concurrency 1

# 免费预览
node "<SKILL_DIR>/scripts/generate.mjs" --prompt "预览请求" --aspect 16:9 --resolution 4K --dry-run

# 任务和恢复
node "<SKILL_DIR>/scripts/generate.mjs" --job-status
node "<SKILL_DIR>/scripts/generate.mjs" --job-status "<JOB_ID>"
node "<SKILL_DIR>/scripts/generate.mjs" --retry-download "<PENDING_JSON>"
```

运行 `--help` 查看完整参数。

## 模型档位

模型可见性来自 `GET /v1/models`，但 YiAI 没有单独的图片能力目录，所以本插件内置 `scripts/profiles.json` 来保存可核对的参数映射；它不会从远端下载模型清单，也不会假装知道任意模型的全部能力。

| 档位 | 识别规则 | 参数处理 |
| --- | --- | --- |
| `gpt-image` | `gpt-image-*` | 10 种比例 × 1K/2K/4K 换算为 `size`；`--quality`、`--background`、`--output-format`；透明背景需 PNG/WebP。 |
| `grok` | `grok-imagine`、`grok-imagine-edit`、`grok-imagine-image*` | 13 种比例、1K/2K 写入 `aspect_ratio`/`resolution`；改图最多 3 张参考图；不接受质量/背景/输出格式参数。 |
| `generic` | 其它（包括 Gemini 图片、Seedream、未知模型） | 不换算比例/分辨率；只提交显式 `--size` 和公共字段；能力未校验。 |

`--profile` 可显式指定 `gpt-image`、`grok` 或 `generic`，用于自定义模型别名。用户点名的模型不会被自动替换。

### 限制

- 不调用 `/v1/responses` 或 `/v1/chat/completions`，只走 YiAI 的 Images API。
- 不支持 mask；参考图只支持 PNG、JPEG、WebP，本地单文件上限 20MB。
- 每次生成请求只期望一张图；`--count` 和批量模式会拆成独立请求。
- 不包含 Midjourney、工作流式逐项批处理、异步图片任务、流式中途图、自动价格判断、代理配置、图形配置页和 Claude Code/Codex/ZCode 市场清单。
- 不跟随 API 重定向，避免把 API Key 发到重定向目标。
- 结果 URL 下载不会携带 API Key，也不会保存 Cookie；只接受能识别为图片的内容。
- 一次调用最多 100 个任务，并发最多 8；超过时请拆分成多次。
- 测试只使用本地模拟服务；没有在自动化测试中调用真实付费生图。

## 安全与恢复

每次付费运行会先打印 `Job:` 和任务记录路径，并在发请求前把记录写入磁盘。任务记录保存在：

```text
~/.yiai-image-gen/jobs/
```

如果该目录在工作区外不可写，会转到当前目录 `.yiai-image-gen-jobs/`。记录里包含模型、端点、尺寸、HTTP 状态和结果路径，**不保存提示词正文、API Key 或参考图片内容**。

- 任何可能已发出的生图请求失败后都会显示 `[NO-AUTO-RETRY]`。插件不会自动重发，也不会换模型、换参数或换端点偷偷重试。
- `--job-status` 只读取本地记录，不联网。状态含义：

| 状态 | 含义 |
| --- | --- |
| `queued` | 尚未开始；如果进程已退出，属于未发出。 |
| `sending` | 请求已发起或可能发起；进程若已中断，状态未知，可能已扣费。 |
| `responded` | 收到网关成功响应但结果未完整记录；可能已扣费。 |
| `saved` | 所有结果图片已保存。 |
| `not-sent` | 请求确认未发出，不产生费用。 |
| `rejected` | 网关以 4xx 拒绝；通常未生成，修正前不要原样重试。 |
| `unknown` | 发出后超时、断线、5xx 或无法解析；可能已扣费，不要自动重发。 |
| `empty-result` | 网关返回成功但没有图片；可能已扣费。 |
| `billed-not-saved` | 图片已生成但未全部保存；可能已扣费，可查看待下载记录。 |

- 批量请求收到 401、402、403、404 时会停止提交剩余任务，并把它们标为 `not-sent`；这通常影响同一个 Key 的全部请求。
- 结果图片是 URL 且下载失败时，输出目录会留下一个 `.yiai-pending-*.json` 文件，权限为 `0600`（URL 可能带签名）。使用 `--retry-download` 只下载，不创建新的生图请求；链接过期后重下可能失败。
- 初始任务记录写入失败时不会发出付费请求。目录不可写时生成命令会拒绝继续，而不是留下无法追踪的请求。
- API Key 以明文保存在本机配置文件中（环境变量则只存在于进程中）。配置文件权限在 POSIX 上限制为 `0600`；本插件不读取或修改其它客户端保存的 Key。

退出码：`0` 全部结果已保存；`1` 参数、配置或预检失败，未发出付费请求；`2` 有请求已尝试但未全部保存；`130` 被中断。

## 与 88API-image-gen 的关系

功能形态参考了 [`blackdm666/88API-image-gen`](https://github.com/blackdm666/88API-image-gen)。该参考仓库当前没有提供可见的 LICENSE，因此本项目没有复制它的源码、`SKILL.md` 文案或图片资源；命令行、模型档位、错误处理和文档均为独立实现，并与 YiAI 的 Images API 对齐。

## 开发与测试

在本目录运行：

```powershell
npm test
npm run check
node dsh/package.test.mjs
node --check plugins/yiai-image-gen/skills/yiai-image-gen/scripts/generate.mjs
npm pack --dry-run
```

`npm test` 使用 Node 内置测试运行器和本地 HTTP 模拟服务，不需要真实 Key、余额或外网。重点覆盖：

- 配置读写、Key 脱敏、环境变量优先级和目录回退；
- 模型档位、尺寸换算、参数互斥、参考图校验和 JSON/multipart 请求；
- 连接前失败、连接后超时/中断、HTTP 错误分类；
- 超时或 5xx 不自动重发生成请求；
- 结果图片 b64/URL、无认证下载、下载失败记录与只重下恢复；
- 批量并发、认证失败停止调度；
- DSH 包结构、locale、图标和版本一致性。

更新模型档位时修改 `plugins/yiai-image-gen/skills/yiai-image-gen/scripts/profiles.json`，并同步补充 `test/profiles.test.mjs` 和 `test/plan.test.mjs`。不要把模型能力写成对任意上游的保证；无法核对的模型继续走 `generic`。

## 许可证

本项目采用 LGPL-3.0-or-later，许可证文本见 [LICENSE](LICENSE)。
