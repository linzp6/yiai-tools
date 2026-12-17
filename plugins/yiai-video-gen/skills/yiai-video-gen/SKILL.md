---
name: yiai-video-gen
description: 通过用户自托管的 YiAI 网关生成视频并保存到本地（Seedance、MiniMax、HappyHorse）。用于文生视频、首帧/尾帧/参考图图生视频、选择或设置视频默认模型、预览视频请求参数、检查中断的视频任务、继续查询已创建任务并下载视频。需要 Node.js 18+，以及本机已配置的 YiAI 网关地址和 API Key（与 yiai-image-gen 共享）。
---

# YiAI 视频生成（yiai-video-gen）

使用本技能的 CLI 调用用户自己的 YiAI 网关，创建 Seedance、MiniMax 或 HappyHorse 视频任务，轮询到完成后把视频保存到本地。你的职责是把用户需求转成正确命令，并如实报告结果；不要自己编造模型能力或视频链接。

## 依赖与边界

- 需要 Node.js 18+、可访问的 YiAI 网关、以及具有视频模型权限的 API Key。
- 网关地址和 API Key 与 `yiai-image-gen` 技能共享：配置文件仍为 `~/.yiai-image-gen/config.json`，环境变量仍为 `YIAI_IMAGE_BASE_URL` / `YIAI_IMAGE_API_KEY`。共享配置目录可用 `YIAI_IMAGE_CONFIG_DIR` 覆盖。
- 视频默认模型单独保存在同目录下的 `video-config.json`；不要把它当成图片默认模型。
- DSH 目前只有「生图配置」面板，没有视频配置面板；视频默认模型和参数要用本技能 CLI。不要承诺 DSH 面板里可以改视频设置。
- 当前只支持三个 provider：Seedance、MiniMax、HappyHorse。其他视频模型即使出现在 `/v1/models` 里，也不要擅自当作已支持模型。
- 当前输入只支持提示词和图片（首帧、尾帧、参考图）；不支持参考视频、参考音频或 HappyHorse `video-edit` 模型。
- 生成视频会扣费；模型列表、`--dry-run`、任务状态查询、轮询和下载不产生额外生成费用。不要用真实付费调用做测试。

## 先检查配置

1. 运行：

   ```bash
   node "<技能目录>/scripts/generate.mjs" --get-config
   ```

   检查网关、API Key（只显示脱敏值）是否已配置，以及是否已经有视频默认模型。

2. 如果缺少网关或 Key，向用户索要，然后使用本技能保存（会写入与生图共享的配置）：

   ```bash
   node "<技能目录>/scripts/generate.mjs" --set-base-url "<YOUR_YIAI_GATEWAY>"
   node "<技能目录>/scripts/generate.mjs" --set-key "<YOUR_YIAI_API_KEY>"
   ```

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

## 模型与输入

模型名决定 provider：`doubao-seedance-*` / `seedance-*` → Seedance；`minimax-h3*` / `MiniMax-Hailuo-*` 等 → MiniMax；`happyhorse-*` → HappyHorse。模型不匹配或只想用自定义别名时，显式传 `--provider`。`happyhorse-*-video-edit` 暂不支持。

- **文生视频**：提供 `--prompt`，不要加图片参数。
- **首帧图生视频**：`--first-frame <图片>`；Seedance 和 MiniMax 可再配 `--prompt`。MiniMax 必须提供非空 `--prompt`；HappyHorse i2v 模型必须有且只能有一张首帧图。
- **尾帧**：Seedance / MiniMax 支持 `--last-frame <图片>`；HappyHorse 不支持尾帧。
- **参考图**：`--reference-image <图片>` 可重复，最多 9 张。HappyHorse `r2v` 模型需要至少一张参考图，且不能混入首帧；`t2v` 模型不能带图片。
- 本地图片支持 PNG、JPEG、WebP，单个文件最大 20MB；也可以传 `https://` / `http://` 图片 URL。CLI 会把本地图片转成 data URL 发给网关。
- MiniMax 的 `content` 协议必须包含非空文本；即使只做图生视频，也要有 `--prompt`。

用户没有指定参数时，CLI 会补 provider 默认值：

| provider | 默认时长 | 默认分辨率 |
| --- | --- | --- |
| Seedance | 5 秒 | 720p |
| MiniMax H3 | 5 秒 | 2K |
| MiniMax Hailuo | 6 秒 | 768P |
| HappyHorse | 5 秒 | 720P |

`--duration`、`--resolution`、`--aspect`（如 `16:9`、`9:16`、`adaptive`）只在用户明确要求时传入；未指定比例时不要凭空加比例。实际支持情况以模型和网关返回为准。

## 生成

先确认模型和输入，再构造命令。新模型、复杂参数或用户不确定时，先用 `--dry-run` 免费预览：

```bash
node "<技能目录>/scripts/generate.mjs" --dry-run \
  --model "doubao-seedance-2-0-260128" \
  --prompt "海浪拍打礁石，镜头缓慢推进" \
  --duration 5 --resolution 720p
```

文生视频：

```bash
node "<技能目录>/scripts/generate.mjs" \
  --prompt "海浪拍打礁石，镜头缓慢推进"
```

图生视频 / 多图输入：

```bash
node "<技能目录>/scripts/generate.mjs" \
  --prompt "让人物缓慢转头" \
  --first-frame "./first.png" \
  --reference-image "./style.png"
```

默认行为：创建任务 → 轮询状态 → 下载并保存视频。工作流如下：

1. 命令会先打印 `Job:`、`Task record:` 和输出目录，然后才发起付费创建请求。
2. 创建成功后会打印 `Provider task:` 并继续查询。默认最长等 1800 秒，查询间隔 5 秒。
3. 完成后打印 `视频已保存: <绝对路径>`。把实际保存路径、provider、模型、关键参数（时长 / 分辨率 / 比例）和实际使用的默认值报告给用户；不要把默认值说成用户指定值。
4. 保存后不要再调用生成命令，也不要用相同参数再次提交。

预览与辅助参数：

- `--dry-run`：不联网、不需要 API Key，打印将要发送的 provider、模型、参数和请求体；不会创建任务记录。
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

  这个命令只查询已有任务并下载，不会调用创建接口。`--resume` 使用当前配置的网关和 Key；如果 Key 变了，先用 `--set-key` 修正。任务记录中保存了创建时的 provider、模型和输出目录。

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
- 出错时按 HTTP 状态处理：401/403 检查 Key、分组权限和模型可见性；400/422 检查模型是否支持对应输入、时长、分辨率、比例；402 检查余额；404 检查模型、路由或任务归属。
- 本技能没有视频配置面板，`--set-model` / `--choose-model` / `--set-base-url` / `--set-key` 会直接修改本机配置。不要修改共享配置来“测试”，除非用户明确要求。
- 不要承诺生成一定成功；以网关实际任务状态和返回为准。

## 常用检查命令

```bash
node "<技能目录>/scripts/generate.mjs" --get-config
node "<技能目录>/scripts/generate.mjs" --list-models
node "<技能目录>/scripts/generate.mjs" --job-status
node "<技能目录>/scripts/generate.mjs" --job-status "<任务号>"
node "<技能目录>/scripts/generate.mjs" --resume "<任务号>"
```

只要执行了付费创建并拿到结果，就报告：Job 号、provider、模型、最终视频绝对路径、时长/分辨率/比例（区分默认值与用户指定值），以及任何失败或未完成状态。
