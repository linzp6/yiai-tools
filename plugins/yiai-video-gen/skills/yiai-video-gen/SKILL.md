---
name: yiai-video-gen
description: 通过用户自托管的 YiAI 网关生成视频并保存到本地（Seedance、MiniMax、HappyHorse）。用于文生视频、首帧/尾帧/参考图图生视频、选择或设置视频默认模型、在 DSH「视频配置」中保存模型默认参数、生成前确认必填参数、预览视频请求、检查中断的视频任务、继续查询已创建任务并下载视频。需要 Node.js 18+，以及本机已配置的 YiAI 网关地址和 API Key（默认与 yiai-image-gen 共享，也可为视频独立配置）。
---

# YiAI 视频生成（yiai-video-gen）

使用本技能的 CLI 调用用户自己的 YiAI 网关，创建 Seedance、MiniMax 或 HappyHorse 视频任务，轮询到完成后把视频保存到本地。你的职责是把用户需求转成正确命令，并如实报告结果；不要自己编造模型能力、参数或视频链接。

**生成视频会扣费。** 选择模型后，必须先按本技能的参数表确认该模型的必填参数和取值，再运行创建命令。DSH 中用户保存过的「视频配置」默认值视为已确认；其他智能体没有 DSH 面板，必须在对话里向用户详细说明参数并得到确认后才能生成。不要只根据模型名直接发起付费请求。

## 依赖与边界

- 需要 Node.js 18+、可访问的 YiAI 网关、以及具有视频模型权限的 API Key。
- 网关地址和 API Key 默认与 `yiai-image-gen` 技能共享：共享配置为 `~/.yiai-image-gen/config.json`，共享环境变量仍为 `YIAI_IMAGE_BASE_URL` / `YIAI_IMAGE_API_KEY`。也可以只给视频独立配置：`~/.yiai-image-gen/video-config.json` 的 `video_base_url` / `video_api_key`，或环境变量 `YIAI_VIDEO_BASE_URL` / `YIAI_VIDEO_API_KEY`；没有独立值时回退到共享配置。配置目录可用 `YIAI_IMAGE_CONFIG_DIR` 覆盖。
- 视频默认模型和按模型保存的默认参数在 `~/.yiai-image-gen/video-config.json`；不要把它们当成图片默认模型。
- 新版 DSH 聊天输入框工具栏同时提供「生图配置」和「视频配置」。视频配置面板可保存默认视频模型、时长、分辨率和宽高比；面板只保存配置，不会生成视频或扣费。
- 当前只支持三个 provider：Seedance、MiniMax、HappyHorse。其他视频模型即使出现在 `/v1/models` 里，也不要擅自当作已支持模型。
- 当前输入只支持提示词和图片（首帧、尾帧、参考图）；不支持参考视频、参考音频或 HappyHorse `video-edit` 模型。
- 当前 CLI 未暴露的可选字段（例如 `generate_audio`、`watermark`、`return_last_frame` 等）保持上游默认值，不要自行编造字段。MiniMax 的 `generate_audio` 官方默认 `true`。
- 官方参数文档：
  - MiniMax：[创建视频生成任务 V2](https://platform.minimax.cn/docs/api-reference/video-generation-v2-create)、[视频生成指南](https://platform.minimax.cn/docs/guides/video-generation)、[接口概览 · 视频模型](https://platform.minimax.cn/docs/api-reference/api-overview#%E8%A7%86%E9%A2%91%E6%A8%A1%E5%9E%8B)
  - Seedance：[创建视频生成任务 API](https://ark.volcengine.com/region:cn-beijing/docs/create-video-generation-task-api)
- 生成视频会扣费；模型列表、`--dry-run`、任务状态查询、轮询和下载不产生额外生成费用。不要用真实付费调用做测试。

## 先检查配置

1. 运行：

   ```bash
   node "<技能目录>/scripts/generate.mjs" --get-config
   ```

   检查网关、API Key（只显示脱敏值）、视频默认模型，以及是否已有保存的视频默认参数。

   - 输出 `视频默认参数（来自视频配置）` 表示该模型已有用户确认的默认时长 / 分辨率 / 比例。
   - 输出 `视频默认参数: 未保存` 时，不能把插件内置建议当成用户确认值；MiniMax H3 系列必须按下方流程确认，或在 DSH 的视频配置面板保存。

2. 如果缺少网关或 Key，向用户索要，然后使用本技能保存。先看 `--get-config` 显示的来源：`环境变量` 表示继续使用环境变量，不要另存；`配置文件（视频独立）` 表示更新视频独立配置；`配置文件（共享）` 或未配置表示当前使用共享回退。

   ```bash
   # 共享配置（没有独立配置时，生图和视频都使用它）
   node "<技能目录>/scripts/generate.mjs" --set-base-url "<YOUR_YIAI_GATEWAY>"
   node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"

   # 只在用户要求视频使用独立网关/Key 时使用；不会修改生图配置
   node "<技能目录>/scripts/generate.mjs" --set-video-base-url "<YOUR_VIDEO_GATEWAY>"
   node "<技能目录>/scripts/generate.mjs" --set-video-key "<YOUR_VIDEO_API_KEY>"

   # 清除视频独立配置，回退到共享配置
   node "<技能目录>/scripts/generate.mjs" --clear-video-credentials
   ```

   - 取值顺序：`YIAI_VIDEO_*` 环境变量 → `video-config.json` 的 `video_*` → `YIAI_IMAGE_*` 环境变量 → `config.json` 共享 `base_url` / `api_key`；URL 和 Key 分别按此顺序取值。用户明确说“视频单独用……”“不要影响生图”时使用 `--set-video-*`；用户只是配置唯一一套地址/Key 时使用共享的 `--set-base-url` / `--set-key`。
   - 网关填根地址，不要带 `/v1`、`/v1/videos`、`/api/v3/...` 或任务路径。
   - 不要把 Key 写到项目文件、日志或可提交的位置。
   - 如果保存配置时客户端以目录不可写为由拒绝，请告诉用户需要让该命令写入用户家目录下的 `~/.yiai-image-gen`，在用户允许后重试；不要用设置临时目录来绕过沙箱。如果客户端无法授权，停止并说明原因。

3. 如果还没有默认视频模型，运行免费列表：

   ```bash
   node "<技能目录>/scripts/generate.mjs" --list-models
   ```

   把可见的 Seedance / MiniMax / HappyHorse 候选列给用户，让用户选。用户选定后保存：

   ```bash
   node "<技能目录>/scripts/generate.mjs" --choose-model "<完整模型 ID>"
   ```

   - 用户点名某个模型时，不要自动换成默认模型或别的模型。
   - 列表之外的自定义别名可以用 `--set-model "<模型名>"`；这类别名在生成时要显式加 `--provider seedance|minimax|happyhorse`，或者名字本身能被识别。
   - 如果列表为空，检查 Key 所在分组是否开启了视频生成、模型白名单和上游配置；不要编造默认模型。

## 选择模型后：必填参数与官方取值

官方接口和本插件当前支持的关键参数如下。**官方文档更新后以文档为准**；这里列出的是当前插件会校验或使用的子集。

### MiniMax H3 系列

`MiniMax-H3`、`MiniMax-H3-Highspeed`、`MiniMax-H3-Lite`、`MiniMax-H3-Max`（以及对应的 `minimax-h3*` 名称）。

| 模型 | 分辨率 | 时长（整数秒） | 必须确认 |
| --- | --- | --- | --- |
| MiniMax H3 | 768P / 2K | 4–15 | `--prompt`、`--duration`、`--resolution`；纯文本还要具体 `--aspect` |
| MiniMax H3 Highspeed | 480P / 768P | 4–15 | 同上 |
| MiniMax H3 Lite | 480P / 768P | 4–15 | 同上；参考生视频不支持 ratio=adaptive |
| MiniMax H3 Max | 480P / 768P | 5–15 | 同上；使用尾帧时必须同时提供首帧 |

- MiniMax 的 `content` 必须包含非空文本提示词；即使只做图生视频，也必须提供 `--prompt`。H3 的提示词最长 7000 字符。
- **MiniMax H3 插件不提供时长、分辨率或纯文本比例的默认值。** 必须显式传入，或使用 DSH「视频配置」为这个精确模型保存过的默认值；否则 CLI 会在创建前报错。不要用别的模型或猜测值代替。
- 纯文本（t2va）：`ratio` 必填且**不能是 `adaptive`**，可用 `16:9`、`4:3`、`1:1`、`3:4`、`9:16`、`21:9`。
- 首帧/尾帧图生视频（i2va）：比例固定为 `adaptive`；即使传了具体比例也不会生效。
- 参考图生视频（r2va）：比例可不传（默认 `adaptive`）；但 H3 Lite 不支持 `adaptive`，必须指定具体比例。
- 不能混用参考图（`--reference-image`）与首帧/尾帧（`--first-frame` / `--last-frame`）；首帧和尾帧各最多一张，参考图最多 9 张。
- 旧版 `MiniMax-Hailuo-*` 仍由插件兼容：插件默认 6 秒 / 768P，时长可选 6 或 10 秒、分辨率 768P / 1080P；当前官方文档以 H3 为准，旧模型能力以网关和上游为准。

### Seedance

- 必填：`model` 和 `content`（`--prompt` 或至少一张输入图片）。插件默认 `duration=5`、`resolution=720p`、`ratio=adaptive`。
- ratio：`16:9`、`4:3`、`1:1`、`3:4`、`9:16`、`21:9`、`adaptive`；Seedance 2.x 官方默认 `adaptive`。
- `duration`：Seedance 2.5 系列支持 4–30 秒或 `-1`（自动）；Seedance 2.0 系列支持 4–15 秒或 `-1`（自动）。Seedance 2.5 的时长请以用户确认值或 DSH 视频配置为准；官方文档说明 2.5 默认 `-1`，本插件未配置时默认 5 秒。
- 分辨率：

| 模型系列 | 可用分辨率 |
| --- | --- |
| Seedance 2.5（标准） | 480p / 720p / 1080p / 4k |
| Seedance 2.5-flash | 480p / 720p |
| Seedance 2.0（标准） | 480p / 720p / 1080p / 4k |
| Seedance 2.0-fast / mini | 480p / 720p |

- Seedance 1.0 及无法识别版本的旧/自定义模型：插件保留通用参数解析和默认 5 秒 / 720p / adaptive，实际能力以网关和上游文档为准。
- 当前 CLI 未暴露 `generate_audio`、`watermark`、`return_last_frame` 等可选字段；它们保持上游默认。不要因为官方文档有这些字段就自行添加未支持的 CLI 参数。

### HappyHorse

- 必填：`model` 和 `input`（`--prompt` 或相应输入图片）；插件默认 5 秒 / 720P。
- `happyhorse-*-video-edit` 不支持；`t2v` 不接受图片；`i2v` 必须有且只能有一张首帧；`r2v` 必须使用参考图且不能混入首帧；不支持尾帧。
- HappyHorse 的时长、分辨率可用范围取决于具体模型；DSH 视频配置允许自定义。不要宣称所有 HappyHorse 模型支持同样的档位。

### 确认流程（生成前必须）

1. **其他智能体（没有 DSH 视频配置面板）**：选出模型后，把模型名、provider、必填项、可选值的完整列表、插件默认值（如有）以及上面的官方文档链接告知用户，并等待用户明确确认具体参数。确认前不要运行生成命令。用户确认后，用显式 `--duration` / `--resolution` / `--aspect` 传入这些值。
2. **DSH 智能体**：先看 `--get-config`。如果用户已在「视频配置」为当前模型保存了默认值，且用户本次没有要求改参数，可以直接使用这些默认值，但仍要在回复里报告实际生效的模型和参数。若模型（特别是 MiniMax H3）缺少必填默认值，请让用户在聊天输入框工具栏点击「视频配置」保存，或提供明确参数；不要擅自补默认值。
3. 其他智能体或 DSH 用户本次明确要求新参数、或模型没有保存默认值时，同样必须先确认再生成。
4. 确认后可以先运行 `--dry-run` 检查实际请求体、参数来源（命令行 / 视频配置默认 / 插件默认 / 官方规则）和模型必填项；`--dry-run` 免费且不联网。

## 模型与输入

模型名决定 provider：`doubao-seedance-*` / `seedance-*` → Seedance；`minimax-h3*` / `MiniMax-Hailuo-*` 等 → MiniMax；`happyhorse-*` → HappyHorse。模型不匹配或只想用自定义别名时，显式传 `--provider`。`happyhorse-*-video-edit` 暂不支持。

- **文生视频**：提供 `--prompt`，不要加图片参数。
- **首帧图生视频**：`--first-frame <图片>`；Seedance 和 MiniMax 可再配 `--prompt`。MiniMax 始终必须提供非空 `--prompt`；HappyHorse i2v 模型必须有且只能有一张首帧图。
- **尾帧**：Seedance / MiniMax 支持 `--last-frame <图片>`；HappyHorse 不支持尾帧。MiniMax H3 Max 使用尾帧时必须同时提供首帧。
- **参考图**：`--reference-image <图片>` 可重复，最多 9 张。HappyHorse `r2v` 模型需要至少一张参考图，且不能混入首帧；`t2v` 模型不能带图片。MiniMax 不能混用参考图与首帧/尾帧。
- 本地图片支持 PNG、JPEG、WebP，单个文件最大 20MB；也可以传 `https://` / `http://` 图片 URL。CLI 会把本地图片转成 data URL 发给网关。

CLI 参数优先级：

1. 本次命令行显式参数（`--duration` / `--resolution` / `--aspect`）。
2. 视频配置中该精确模型的 `generation_defaults`（在 DSH 视频配置保存，或手动维护 `video-config.json`）。
3. 插件内置默认值（Seedance、MiniMax Hailuo、HappyHorse 有；**MiniMax H3 系列的时长/分辨率/纯文本比例没有**）。
4. MiniMax H3 的模式规则（例如图生视频比例固定 `adaptive`）。

默认值参考：

| 模型 | 插件默认时长 | 插件默认分辨率 | 插件默认比例 |
| --- | --- | --- | --- |
| Seedance | 5 秒 | 720p | adaptive |
| MiniMax H3 系列 | 无（必须确认或配置） | 无（必须确认或配置） | 无（纯文本必须确认具体值） |
| MiniMax Hailuo | 6 秒 | 768P | 未指定 |
| HappyHorse | 5 秒 | 720P | 未指定 |

`--dry-run` 会打印实际生效参数、参数来源和模型必填项。不要把插件建议值或默认值说成用户指定值。

## DSH 视频配置面板

- 在 DSH 聊天输入框的工具栏内点击「视频配置」打开弹窗；新建对话也可用。
- 面板从当前 `/v1/models` 列出可见的视频模型，可选择默认视频模型，并为该模型保存时长、分辨率和宽高比。
- 保存时也会把所选模型设为默认视频模型；默认参数按模型分别保存。之后新视频生成在未显式传参时会优先使用这些默认值。
- **MiniMax H3** 的时长、分辨率、比例在面板里标为必填，必须填写后保存；如果直接使用 CLI，缺少会报错，不会发出付费请求。
- 面板按视频凭据（视频独立配置优先，否则回退到共享配置）读取模型列表，并读写视频配置文件（默认 `~/.yiai-image-gen/video-config.json`，可用 `YIAI_IMAGE_CONFIG_DIR` 覆盖）；不会生成视频、不会扣费。模型列表、`--dry-run`、状态查询和下载同样不产生生成费用。
- 模型还没有保存默认值时，面板会用建议值预填；只有用户点击保存后才算写入。面板会保留已保存但当前不受支持或已被隐藏的默认模型并标记出来，不会静默替换。
- 模型选择旁可点击「拉取最新模型」重新读取当前 `/v1/models`。面板只展示模型和默认参数配置，不展示长篇参数解释；生成前仍以本技能的参数表和官方文档为准。若用户已经在面板保存了默认值，不要再让用户重复选择；先运行 `--get-config` 或直接使用 CLI 生效的参数，并如实报告。
- 「生图配置」按钮仍然只配置图片；视频参数不会套用到图片。

## 生成

先确认模型和输入，再构造命令。新模型、复杂参数或用户不确定时，先用 `--dry-run` 免费预览：

```bash
node "<技能目录>/scripts/generate.mjs" --dry-run \
  --model "doubao-seedance-2-0-260128" \
  --prompt "海浪拍打礁石，镜头缓慢推进" \
  --duration 5 --resolution 720p --aspect adaptive
```

Seedance 文生视频（未配置默认值时显式传参）：

```bash
node "<技能目录>/scripts/generate.mjs" \
  --model "doubao-seedance-2-0-260128" \
  --prompt "海浪拍打礁石，镜头缓慢推进" \
  --duration 5 --resolution 720p --aspect 16:9
```

MiniMax H3 文生视频：必须确认时长、分辨率和具体比例（若 DSH 面板已保存该模型默认值，可省略对应参数）：

```bash
node "<技能目录>/scripts/generate.mjs" \
  --model "minimax-h3" \
  --prompt "海浪拍打礁石，镜头缓慢推进" \
  --duration 5 --resolution 2K --aspect 16:9
```

MiniMax H3 首帧图生视频：时长和分辨率仍需确认；比例自动使用 adaptive：

```bash
node "<技能目录>/scripts/generate.mjs" \
  --model "minimax-h3" \
  --prompt "让人物缓慢转头" \
  --first-frame "./first.png" \
  --duration 5 --resolution 2K
```

多参考图（示例；MiniMax H3 参考图生视频的比例可省略，H3 Lite 必须传具体比例）：

```bash
node "<技能目录>/scripts/generate.mjs" \
  --model "minimax-h3" \
  --prompt "保持角色服装和场景风格" \
  --reference-image "./style.png" \
  --duration 5 --resolution 2K --aspect 16:9
```

默认行为：创建任务 → 轮询状态 → 下载并保存视频。工作流如下：

1. 命令会先打印 `Job:`、`Task record:` 和输出目录，然后才发起付费创建请求。
2. 创建成功后会打印 `Provider task:` 并继续查询。默认最长等 1800 秒，查询间隔 5 秒。
3. 完成后打印 `视频已保存: <绝对路径>`。把实际保存路径、provider、模型、关键参数（时长 / 分辨率 / 比例）和参数来源报告给用户；不要把默认值或配置值说成用户本次指定值。
4. 保存后不要再调用生成命令，也不要用相同参数再次提交。

预览与辅助参数：

- `--dry-run`：不联网、不需要 API Key，打印将要发送的 provider、模型、参数、来源和请求体；不会创建任务记录。
- `--submit-only`：只创建任务并返回 `Job:` / `Provider task:`，不等待完成。之后用 `--resume "<任务号>"` 查询。
- `--output-dir "<目录>"`：只有用户明确要求保存位置或权限问题需要时才使用。默认保存到 `~/Videos/yiai-video-gen`，不可写时回退到当前目录的 `yiai-videos`。把实际保存路径告诉用户。
- `--poll-interval-seconds` / `--max-wait-seconds`：用户明确要求时才调整；不要把等待时间设得很短然后反复重新提交。

## 长任务、超时与恢复

视频任务通常需要几分钟，等待期间可能超过一次命令调用的超时。

- 如果命令超时、被中断或用户关闭了终端：**不要再次运行生成命令**。先运行 `--job-status`，不带任务号时查看最近任务：

  ```bash
  node "<技能目录>/scripts/generate.mjs" --job-status
  node "<技能目录>/scripts/generate.mjs" --job-status "<任务号>"
  ```

- 如果任务是 `accepted`、`running`、`query_failed`、`succeeded` 或 `download_failed`，并且有 provider task ID，运行：

  ```bash
  node "<技能目录>/scripts/generate.mjs" --resume "<任务号>"
  ```

  这个命令只查询已有任务并下载，不会调用创建接口。`--resume` 使用当前生效的视频网关和 Key（视频独立配置优先，否则共享配置）；如果 Key/地址变了，按来源用 `--set-video-key` / `--set-video-base-url` 或共享的 `--set-key` / `--set-base-url` 修正。任务记录中保存了创建时的 provider、模型和输出目录。

- 如果任务状态是 `unknown`，或者创建时输出 `[NO-AUTO-RETRY]` / 提到“请求可能已经发出”：不要重新提交。先让用户确认网关是否已经受理；可能已扣费。缺少 provider task ID 时，CLI 无法替你查询。
- 创建请求返回 `unknown`、`sending` 或网络错误时，检查 `--job-status`。只有状态明确为 `not-sent`（未发出，不会扣费）或 `rejected`（网关明确拒绝）时，才可以在修正问题后手动重新提交。
- 任务失败（`failed`）或明确被拒绝后不要自动重试；让用户决定。失败详情见 `--job-status <任务号>`。
- 下载失败时任务仍已完成；用 `--resume` 重新查询并下载，不要重新创建。
- 任务状态查询和下载是免费操作。状态查询返回 HTTP 错误、网络错误或无法解析的响应时，CLI 会立即停止并记录 `query_failed`；之后用 `--resume` 重试查询，不会产生新的生成费用。
- `--job-status` 显示 `query_failed` 时，不要把它当作任务失败，也不要重新创建；先修复网关或网络，再用 `--resume <任务号>` 继续查询。

## 安全与输出

- 创建请求不会自动重试；轮询只在任务仍为待处理状态时继续，遇到状态查询错误会立即停止；下载可以重试，但都要使用已有任务 ID。
- 任务记录不保存 API Key、提示词正文、图片 base64 或输出入参的完整 URL；保存的是 provider、模型、请求参数摘要、provider task ID、状态和结果路径。
- `--get-config` 和 `--set-key` 只显示脱敏后的 Key。不要把 Key 打印给用户或写进命令输出。
- 出错时按 HTTP 状态处理：401/403 检查 Key、分组权限和模型可见性；400/422 检查模型是否支持对应输入、时长、分辨率、比例（MiniMax H3 纯文本缺少具体比例会直接失败）；402 检查余额；404 检查模型、路由或任务归属。
- 本技能的 `--set-model` / `--choose-model` / `--set-base-url` / `--set-key` / `--set-video-base-url` / `--set-video-key` / `--clear-video-credentials` 会直接修改本机配置；DSH 视频配置只修改当前用户确认的默认项。不要修改共享配置或生图独立配置来“测试”，除非用户明确要求。
- 不要承诺生成一定成功；以网关实际任务状态和返回为准。

## 常用检查命令

```bash
node "<技能目录>/scripts/generate.mjs" --get-config
node "<技能目录>/scripts/generate.mjs" --list-models
node "<技能目录>/scripts/generate.mjs" --job-status
node "<技能目录>/scripts/generate.mjs" --job-status "<任务号>"
node "<技能目录>/scripts/generate.mjs" --resume "<任务号>"
```

只要执行了付费创建并拿到结果，就报告：Job 号、provider、模型、最终视频绝对路径、时长/分辨率/比例（区分用户指定值、视频配置默认值和插件默认值），以及任何失败或未完成状态。
