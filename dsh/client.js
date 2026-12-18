window.__ModuleLoader__.load({
  id: 'yiai-tools',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { Fragment, useEffect, useId, useRef, useState } = React

    const NS = 'yiai-tools'
    const CONFIG_ROUTE = 'yiai-tools/config'
    const VIDEO_CONFIG_ROUTE = 'yiai-tools/video-config'

    const zh = {
      'imageConfig.button': '生图配置',
      'imageConfig.refreshModels': '拉取最新模型',
      'imageConfig.refreshing': '拉取中…',
      'imageConfig.refreshFailed': '拉取模型失败：{message}',
      'imageConfig.title': '默认生图配置',
      'imageConfig.subtitle': '用于之后的新生成；改图保持自己的参数，不自动套用。',
      'imageConfig.close': '关闭',
      'imageConfig.cancel': '取消',
      'imageConfig.save': '保存',
      'imageConfig.saving': '保存中…',
      'imageConfig.saved': '已保存，后续新生成会使用这些默认值。',
      'imageConfig.loading': '正在读取图片模型和当前配置…',
      'imageConfig.loadFailed': '读取配置失败：{message}',
      'imageConfig.saveFailed': '保存失败：{message}',
      'imageConfig.requestFailed': '请求失败（HTTP {status}）',
      'imageConfig.invalidResponse': '配置接口返回了无效内容。',
      'imageConfig.sessionUnauthorized': '当前会话未获授权，请刷新页面或重新登录后再试。',
      'imageConfig.retry': '重新加载',
      'imageConfig.model': '生图模型',
      'imageConfig.modelNotChosen': '当前尚未明确选择默认生图模型；保存后会记为你的默认模型。',
      'imageConfig.notInList': '（不在当前 /v1/models 列表中）',
      'imageConfig.modelListFailed': '读取 /v1/models 失败：{message}',
      'imageConfig.missingCredentials': '请先让 Agent 配置 YiAI 网关地址和 API Key，再选择默认模型。',
      'imageConfig.missingBase': '请先让 Agent 配置 YiAI 网关地址。',
      'imageConfig.missingApiKey': '请先让 Agent 配置 YiAI API Key。',
      'imageConfig.noImageModels': '当前 /v1/models 中没有已知的图片模型。仍可保存当前模型和参数，或让 Agent 帮你设置模型。',
      'imageConfig.sizeMode': '尺寸设置',
      'imageConfig.modeNone': '不指定（由 CLI 或网关决定）',
      'imageConfig.modeRatio': '比例 / 分辨率',
      'imageConfig.modeExact': '精确尺寸',
      'imageConfig.aspect': '比例',
      'imageConfig.resolution': '分辨率',
      'imageConfig.size': '精确尺寸',
      'imageConfig.sizePlaceholder': '例如 1024x1536、auto 或 1K',
      'imageConfig.quality': '质量',
      'imageConfig.background': '背景',
      'imageConfig.outputFormat': '输出格式',
      'imageConfig.unset': '不指定',
      'imageConfig.ratioRequired': '比例 / 分辨率模式至少需要选择其中一项。',
      'imageConfig.exactRequired': '精确尺寸模式需要填写尺寸。',
      'imageConfig.footnote': '这些默认值跨会话生效，与 YiAI CLI 共用，并按模型档位（如 GPT Image、Grok Imagine、通用）分别保存；保存时也会把所选模型设为默认模型，这里只保存配置，不会生成图片或产生费用。当前请求中明确指定的模型、尺寸或其他参数仍然优先；实际支持与出图效果仍取决于模型和网关。',
      'imageConfig.reopenToRetry': '关闭后重新打开即可重新读取模型列表。',
      'imageConfig.profileGeneric': '通用',
      'videoConfig.button': '视频配置',
      'videoConfig.refreshModels': '拉取最新模型',
      'videoConfig.refreshing': '拉取中…',
      'videoConfig.refreshFailed': '拉取模型失败：{message}',
      'videoConfig.title': '默认视频配置',
      'videoConfig.subtitle': '用于之后的新视频生成；只保存默认项，不会发起生成或扣费。',
      'videoConfig.close': '关闭',
      'videoConfig.cancel': '取消',
      'videoConfig.save': '保存',
      'videoConfig.saving': '保存中…',
      'videoConfig.saved': '已保存，后续新视频会使用这些默认值。',
      'videoConfig.unsavedDefaults': '当前模型还没有保存的视频默认参数；下方显示的是建议值，点击“保存”后才会写入视频配置并供 CLI 使用。',
      'videoConfig.unsupportedModel': '（当前插件不支持该模型）',
      'videoConfig.loading': '正在读取视频模型和当前配置…',
      'videoConfig.loadFailed': '读取配置失败：{message}',
      'videoConfig.saveFailed': '保存失败：{message}',
      'videoConfig.requestFailed': '请求失败（HTTP {status}）',
      'videoConfig.invalidResponse': '配置接口返回了无效内容。',
      'videoConfig.sessionUnauthorized': '当前会话未获授权，请刷新页面或重新登录后再试。',
      'videoConfig.retry': '重新加载',
      'videoConfig.model': '视频模型',
      'videoConfig.modelPlaceholder': '请选择视频模型',
      'videoConfig.modelNotChosen': '当前尚未明确选择默认视频模型；保存后会记为你的默认模型。',
      'videoConfig.notInList': '（不在当前 /v1/models 列表中）',
      'videoConfig.modelListFailed': '读取 /v1/models 失败：{message}',
      'videoConfig.missingCredentials': '请先让 Agent 配置 YiAI 网关地址和 API Key，再选择默认视频模型。',
      'videoConfig.missingBase': '请先让 Agent 配置 YiAI 网关地址。',
      'videoConfig.missingApiKey': '请先让 Agent 配置 YiAI API Key。',
      'videoConfig.noVideoModels': '当前 /v1/models 中没有已知的视频模型。仍可保存当前模型和参数，或让 Agent 帮你设置模型。',
      'videoConfig.duration': '时长（秒）',
      'videoConfig.resolution': '分辨率',
      'videoConfig.aspect': '宽高比',
      'videoConfig.unset': '不设置',
      'videoConfig.durationValues': '可选：{values} 秒',
      'videoConfig.durationRange': '范围：{min}–{max} 秒',
      'videoConfig.durationAuto': '允许 -1（自动时长）',
      'videoConfig.required': '必填',
      'videoConfig.requiredSuffix': '（必填）',
      'videoConfig.durationRequired': '请填写时长。',
      'videoConfig.resolutionRequired': '请填写分辨率。',
      'videoConfig.aspectRequired': '请选择宽高比。',
      'videoConfig.aspectConcreteRequired': 'MiniMax 默认比例必须是具体比例，不能是 adaptive。',
      'videoConfig.contentRequired': '提示词/图片内容仍需每次生成时提供；这里只保存默认生成参数。',
      'videoConfig.requiredHint': '标有“必填”的字段保存前必须填写，否则新请求可能缺少模型必需参数。',
      'videoConfig.footnote': '这些默认值按模型保存，与视频 CLI 共用（{path}）。保存时会把所选模型设为默认视频模型；这里只保存配置，不会生成视频或扣费。请求中显式传入的参数仍然优先，实际支持与结果以模型和网关为准。',
      'videoConfig.sourceNote': '只保存默认值；修改后不会自动创建视频任务。',
      'videoConfig.reopenToRetry': '关闭后重新打开即可重新读取模型列表。',
      'videoConfig.officialDocs': '官方参数说明：',
      'videoConfig.docsLink': '查看官方文档',
      'videoConfig.resolutionPlaceholder': '例如 720P、1080P',
      'videoConfig.noSpec': '无法读取该模型的参数说明，请先选择当前插件支持的视频模型。',
      'videoConfig.modelRequired': '请选择视频模型。',
      'videoConfig.note-minimax-content-text': 'content 必须包含非空文本提示词。',
      'videoConfig.note-minimax-t2va-ratio': 'MiniMax H3 纯文本（t2va）必须显式指定具体比例（16:9、4:3、1:1、3:4、9:16、21:9），不能使用 adaptive。',
      'videoConfig.note-minimax-i2va-ratio': 'MiniMax H3 使用首帧/尾帧时，比例固定为 adaptive。',
      'videoConfig.note-minimax-r2va-lite': 'MiniMax H3 Lite 参考生视频（r2va）不支持 adaptive，必须指定具体比例。',
      'videoConfig.note-minimax-max-last-frame': 'MiniMax H3 Max 使用尾帧时必须同时提供首帧。',
      'videoConfig.note-minimax-legacy-model': '旧版 MiniMax Hailuo 的参数能力可能不同，生成前请确认上游支持。',
      'videoConfig.note-seedance-content-required': 'Seedance 必须提供 model 和 content（提示词或图片）。',
      'videoConfig.note-seedance-ratio-default': 'Seedance 比例默认 adaptive，可选 16:9、4:3、1:1、3:4、9:16、21:9、adaptive。',
      'videoConfig.note-seedance-2-5-duration': 'Seedance 2.5 官方默认时长为 -1（自动）；本插件默认 5 秒，可在此改为 -1。',
      'videoConfig.note-seedance-small-resolution': 'Fast / Mini / Flash 子型号只支持 480p 和 720p。',
      'videoConfig.note-seedance-auto-duration': 'Seedance 2.x 支持 -1（自动时长）；实际时长范围随模型版本变化。',
      'videoConfig.note-happyhorse-flexible-params': 'HappyHorse 的时长/分辨率可用范围取决于具体上游模型。',
    }

    const en = {
      'imageConfig.button': 'Image settings',
      'imageConfig.refreshModels': 'Fetch latest models',
      'imageConfig.refreshing': 'Fetching…',
      'imageConfig.refreshFailed': 'Failed to fetch models: {message}',
      'imageConfig.title': 'Default image settings',
      'imageConfig.subtitle': 'Applies to new generations; image edits keep their own parameters.',
      'imageConfig.close': 'Close',
      'imageConfig.cancel': 'Cancel',
      'imageConfig.save': 'Save',
      'imageConfig.saving': 'Saving…',
      'imageConfig.saved': 'Saved. New generations will use these defaults.',
      'imageConfig.loading': 'Loading image models and current settings…',
      'imageConfig.loadFailed': 'Failed to load settings: {message}',
      'imageConfig.saveFailed': 'Failed to save: {message}',
      'imageConfig.requestFailed': 'Request failed (HTTP {status})',
      'imageConfig.invalidResponse': 'The settings endpoint returned an invalid response.',
      'imageConfig.sessionUnauthorized': 'This session is not authorized. Refresh the page or sign in again and retry.',
      'imageConfig.retry': 'Reload',
      'imageConfig.model': 'Image model',
      'imageConfig.modelNotChosen': 'No default image model has been chosen yet. Saving records the selected model as your default.',
      'imageConfig.notInList': '(not in the current /v1/models list)',
      'imageConfig.modelListFailed': 'Failed to load /v1/models: {message}',
      'imageConfig.missingCredentials': 'Ask the agent to configure the YiAI gateway URL and API key first, then choose a default model.',
      'imageConfig.missingBase': 'Ask the agent to configure the YiAI gateway URL first.',
      'imageConfig.missingApiKey': 'Ask the agent to configure the YiAI API key first.',
      'imageConfig.noImageModels': 'No known image models are listed by /v1/models right now. You can still save the current model and parameters, or set a model through the agent.',
      'imageConfig.sizeMode': 'Size',
      'imageConfig.modeNone': 'Not set (let the CLI or gateway decide)',
      'imageConfig.modeRatio': 'Aspect ratio / resolution',
      'imageConfig.modeExact': 'Exact size',
      'imageConfig.aspect': 'Aspect ratio',
      'imageConfig.resolution': 'Resolution',
      'imageConfig.size': 'Exact size',
      'imageConfig.sizePlaceholder': 'e.g. 1024x1536, auto, or 1K',
      'imageConfig.quality': 'Quality',
      'imageConfig.background': 'Background',
      'imageConfig.outputFormat': 'Output format',
      'imageConfig.unset': 'Not set',
      'imageConfig.ratioRequired': 'Aspect ratio / resolution mode requires at least one of the two.',
      'imageConfig.exactRequired': 'Exact size mode requires a size.',
      'imageConfig.footnote': 'These defaults apply across sessions, are shared with the YiAI CLI, and are stored separately for each model profile (GPT Image, Grok Imagine, Generic). Saving also sets the selected model as your default. This panel only saves settings; it does not generate images or incur charges. A model, size, or other parameter explicitly supplied for a request still takes precedence; actual support and results depend on the model and gateway.',
      'imageConfig.reopenToRetry': 'Close and reopen this dialog to reload the model list.',
      'imageConfig.profileGeneric': 'Generic',
      'videoConfig.button': 'Video settings',
      'videoConfig.refreshModels': 'Fetch latest models',
      'videoConfig.refreshing': 'Fetching…',
      'videoConfig.refreshFailed': 'Failed to fetch models: {message}',
      'videoConfig.title': 'Default video settings',
      'videoConfig.subtitle': 'Applies to new video generations; saving only stores defaults and never starts a generation or incurs charges.',
      'videoConfig.close': 'Close',
      'videoConfig.cancel': 'Cancel',
      'videoConfig.save': 'Save',
      'videoConfig.saving': 'Saving…',
      'videoConfig.saved': 'Saved. New videos will use these defaults.',
      'videoConfig.unsavedDefaults': 'No video defaults are saved for this model yet. The values below are suggestions; click Save to write them to the video config for the CLI to use.',
      'videoConfig.unsupportedModel': ' (unsupported by this plugin)',
      'videoConfig.loading': 'Loading video models and current settings…',
      'videoConfig.loadFailed': 'Failed to load settings: {message}',
      'videoConfig.saveFailed': 'Failed to save: {message}',
      'videoConfig.requestFailed': 'Request failed (HTTP {status})',
      'videoConfig.invalidResponse': 'The settings endpoint returned an invalid response.',
      'videoConfig.sessionUnauthorized': 'This session is not authorized. Refresh the page or sign in again and retry.',
      'videoConfig.retry': 'Reload',
      'videoConfig.model': 'Video model',
      'videoConfig.modelPlaceholder': 'Choose a video model',
      'videoConfig.modelNotChosen': 'No default video model has been chosen yet. Saving records the selected model as your default.',
      'videoConfig.notInList': '(not in the current /v1/models list)',
      'videoConfig.modelListFailed': 'Failed to load /v1/models: {message}',
      'videoConfig.missingCredentials': 'Ask the agent to configure the YiAI gateway URL and API key first, then choose a default video model.',
      'videoConfig.missingBase': 'Ask the agent to configure the YiAI gateway URL first.',
      'videoConfig.missingApiKey': 'Ask the agent to configure the YiAI API key first.',
      'videoConfig.noVideoModels': 'No known video models are listed by /v1/models right now. You can still save the current model and parameters, or set a model through the agent.',
      'videoConfig.duration': 'Duration (seconds)',
      'videoConfig.resolution': 'Resolution',
      'videoConfig.aspect': 'Aspect ratio',
      'videoConfig.unset': 'Not set',
      'videoConfig.durationValues': 'Allowed: {values} seconds',
      'videoConfig.durationRange': 'Range: {min}–{max} seconds',
      'videoConfig.durationAuto': '-1 (auto duration) is allowed',
      'videoConfig.required': 'Required',
      'videoConfig.requiredSuffix': ' (Required)',
      'videoConfig.durationRequired': 'Enter a duration.',
      'videoConfig.resolutionRequired': 'Enter a resolution.',
      'videoConfig.aspectRequired': 'Choose an aspect ratio.',
      'videoConfig.aspectConcreteRequired': 'MiniMax needs a concrete default aspect ratio; adaptive is not allowed.',
      'videoConfig.contentRequired': 'Prompt/image content is still required for each generation; this panel only saves default generation parameters.',
      'videoConfig.requiredHint': 'Fields marked Required must be filled before saving, so new requests do not miss required model parameters.',
      'videoConfig.footnote': 'These defaults are stored per model and shared with the video CLI ({path}). Saving also sets the selected model as the default video model. This panel only saves settings; it does not generate videos or incur charges. Parameters explicitly supplied in a request still take precedence; actual support and results depend on the model and gateway.',
      'videoConfig.sourceNote': 'Only defaults are saved; changing them does not create a video task.',
      'videoConfig.reopenToRetry': 'Close and reopen this dialog to reload the model list.',
      'videoConfig.officialDocs': 'Official parameter reference:',
      'videoConfig.docsLink': 'Open documentation',
      'videoConfig.resolutionPlaceholder': 'e.g. 720P, 1080P',
      'videoConfig.noSpec': 'Cannot read the parameter specification for this model. Choose a video model supported by this plugin first.',
      'videoConfig.modelRequired': 'Choose a video model.',
      'videoConfig.note-minimax-content-text': 'content must include a non-empty text prompt.',
      'videoConfig.note-minimax-t2va-ratio': 'MiniMax H3 text-to-video requires a concrete aspect ratio (16:9, 4:3, 1:1, 3:4, 9:16, or 21:9); adaptive is rejected.',
      'videoConfig.note-minimax-i2va-ratio': 'With first/last-frame images, MiniMax H3 forces ratio to adaptive.',
      'videoConfig.note-minimax-r2va-lite': 'MiniMax H3 Lite reference-to-video does not accept adaptive; choose a concrete ratio.',
      'videoConfig.note-minimax-max-last-frame': 'MiniMax H3 Max requires a first frame whenever a last frame is used.',
      'videoConfig.note-minimax-legacy-model': 'Legacy MiniMax Hailuo capabilities may differ; verify upstream support before generating.',
      'videoConfig.note-seedance-content-required': 'Seedance requires model and content (prompt or images).',
      'videoConfig.note-seedance-ratio-default': 'Seedance defaults ratio to adaptive; allowed values are 16:9, 4:3, 1:1, 3:4, 9:16, 21:9, and adaptive.',
      'videoConfig.note-seedance-2-5-duration': 'Official Seedance 2.5 default duration is -1 (auto); this plugin defaults to 5 seconds unless you configure it here.',
      'videoConfig.note-seedance-small-resolution': 'Fast / Mini / Flash variants support only 480p and 720p.',
      'videoConfig.note-seedance-auto-duration': 'Seedance 2.x accepts -1 (auto); the valid duration range depends on the model version.',
      'videoConfig.note-happyhorse-flexible-params': 'HappyHorse duration/resolution availability depends on the specific upstream model.',
    }

    const CSS = `
.yiai-imgcfg-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
@media (hover: hover) {
  .yiai-imgcfg-button:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.yiai-imgcfg-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: var(--dsh-frame-overlay-top, 20px) 20px 20px;
  background: var(--dsw-alias-bg-mask-1);
  pointer-events: auto;
}
.yiai-imgcfg-overlay,
.yiai-imgcfg-overlay * {
  box-sizing: border-box;
}
.yiai-imgcfg-modal {
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  max-height: 100%;
  min-height: 0;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  outline: none;
}
.yiai-imgcfg-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 10px;
}
.yiai-imgcfg-headtext {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.yiai-imgcfg-title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.yiai-imgcfg-subtitle {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}
.yiai-imgcfg-close {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.yiai-imgcfg-close:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.yiai-imgcfg-close:disabled {
  opacity: 0.55;
  cursor: default;
}
.yiai-imgcfg-scroll {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  padding: 0 16px 14px;
  overflow-y: auto;
}
.yiai-imgcfg-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.yiai-imgcfg-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.yiai-imgcfg-label {
  font-size: 12px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary);
}
.yiai-imgcfg-controlrow {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.yiai-imgcfg-controlrow select {
  flex: 1 1 160px;
  width: auto;
  min-width: 0;
}
.yiai-imgcfg-controlrow .yiai-imgcfg-link {
  flex: 0 0 auto;
  white-space: nowrap;
}
.yiai-imgcfg-field select,
.yiai-imgcfg-field input[type="text"],
.yiai-imgcfg-field input[type="number"] {
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 30px;
}
.yiai-imgcfg-field select:disabled,
.yiai-imgcfg-field input[type="text"]:disabled,
.yiai-imgcfg-field input[type="number"]:disabled {
  opacity: 0.55;
}
.yiai-imgcfg-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px;
}
.yiai-imgcfg-note,
.yiai-imgcfg-footnote {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}
.yiai-imgcfg-error {
  color: var(--dsw-alias-state-error-primary);
}
.yiai-imgcfg-warning {
  color: var(--dsw-alias-state-warn-label);
}
.yiai-imgcfg-success {
  color: var(--dsw-alias-state-success-primary);
}
.yiai-imgcfg-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-link);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.yiai-imgcfg-link:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary);
}
.yiai-imgcfg-link:disabled {
  color: var(--dsw-alias-label-tertiary);
  text-decoration: none;
  cursor: default;
}
.yiai-imgcfg-link[aria-disabled="true"] {
  color: var(--dsw-alias-label-tertiary);
  text-decoration: none;
  cursor: default;
}
.yiai-imgcfg-link[aria-disabled="true"]:hover {
  color: var(--dsw-alias-label-tertiary);
}
.yiai-imgcfg-loading {
  padding: 4px 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-tertiary);
}
.yiai-imgcfg-feedback {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0 16px 10px;
}
.yiai-imgcfg-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px 14px;
  border-top: 1px solid var(--dsw-alias-border-l2);
}
.yiai-imgcfg-cancel,
.yiai-imgcfg-save {
  padding: 5px 12px;
  border-radius: var(--dsw-radius-sm);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.yiai-imgcfg-cancel {
  border: 1px solid var(--dsw-alias-border-l3);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
}
.yiai-imgcfg-cancel:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.yiai-imgcfg-cancel:disabled {
  opacity: 0.55;
  cursor: default;
}
.yiai-imgcfg-save {
  border: 1px solid transparent;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
.yiai-imgcfg-save:hover:not(:disabled):not([aria-disabled="true"]) {
  background: var(--dsw-alias-button-primary-hover);
}
.yiai-imgcfg-save:disabled,
.yiai-imgcfg-save[aria-disabled="true"] {
  opacity: 0.55;
  cursor: default;
}
.yiai-imgcfg-button:focus-visible,
.yiai-imgcfg-close:focus-visible,
.yiai-imgcfg-link:focus-visible,
.yiai-imgcfg-cancel:focus-visible,
.yiai-imgcfg-save:focus-visible,
.yiai-imgcfg-field select:focus-visible,
.yiai-imgcfg-field input[type="text"]:focus-visible,
.yiai-imgcfg-field input[type="number"]:focus-visible {
  outline: 2px solid var(--dsw-alias-link);
  outline-offset: 1px;
}
.yiai-imgcfg-doclink {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
@media (max-width: 640px) {
  .yiai-imgcfg-overlay {
    padding: var(--dsh-frame-overlay-top, 12px) 12px 12px;
  }
  .yiai-imgcfg-head {
    padding: 12px 12px 8px;
  }
  .yiai-imgcfg-scroll {
    padding: 0 12px 12px;
  }
  .yiai-imgcfg-feedback {
    padding: 0 12px 10px;
  }
  .yiai-imgcfg-actions {
    padding: 10px 12px 12px;
  }
}
`

    const FALLBACK_PROFILE = {
      label: '',
      supportsAspect: false,
      supportsResolution: false,
      supportsSize: true,
      supportsQuality: false,
      supportsBackground: false,
      supportsOutputFormat: false,
      aspects: [],
      resolutions: [],
      qualityValues: [],
      backgroundValues: [],
      outputFormatValues: [],
      transparentOutputFormats: [],
      defaultAspect: null,
      defaultResolution: null,
    }

    function asArray(value) {
      return Array.isArray(value) ? value : []
    }

    function uniqueStrings(values) {
      const seen = new Set()
      const result = []
      for (const value of values) {
        if (typeof value === 'string' && value && !seen.has(value)) {
          seen.add(value)
          result.push(value)
        }
      }
      return result
    }

    function modelOptionsFor(data) {
      const list = asArray(data?.models).map((model) => ({ ...model }))
      if (data?.defaultModel && !list.some((model) => model.id === data.defaultModel)) {
        list.unshift({
          id: data.defaultModel,
          profileId: data.defaultProfileId,
          profileLabel: data.defaultProfileLabel,
          notInList: !data.modelError,
        })
      }
      return list
    }

    function profileFor(data, profileId) {
      return data?.profiles?.[profileId] || FALLBACK_PROFILE
    }

    function profileIdForModel(data, modelId) {
      const info = modelOptionsFor(data).find((model) => model.id === modelId)
      return info?.profileId || data?.defaultProfileId
    }

    function modelOptionLabel(model, tr) {
      const profileLabel = model.profileId === 'generic'
        ? tr('imageConfig.profileGeneric')
        : model.profileLabel
      const parts = [model.id]
      if (profileLabel) parts.push(profileLabel)
      let label = parts.join(' — ')
      if (model.notInList) label += ` ${tr('imageConfig.notInList')}`
      return label
    }

    function formFromData(data, profileId, model) {
      const profile = profileFor(data, profileId)
      const defaults = data?.generationDefaults?.[profileId] || {}
      const supportsRatio = Boolean(profile.supportsAspect && profile.supportsResolution)
      let sizeMode = defaults.size
        ? 'exact'
        : defaults.aspect || defaults.resolution
          ? 'ratio'
          : 'none'
      if (sizeMode === 'ratio' && !supportsRatio) sizeMode = 'none'
      const background = defaults.background || ''
      let outputFormat = defaults.output_format || ''
      if (background === 'transparent' && outputFormat) {
        const transparentFormats = asArray(profile.transparentOutputFormats)
        if (transparentFormats.length > 0 && !transparentFormats.includes(outputFormat)) {
          outputFormat = transparentFormats.includes('png') ? 'png' : ''
        }
      }
      return {
        model: model || data?.defaultModel || '',
        sizeMode,
        aspect: defaults.aspect || '',
        resolution: defaults.resolution || '',
        size: defaults.size || '',
        quality: defaults.quality || '',
        background,
        outputFormat,
      }
    }

    function localModelError(data, tr) {
      if (!data?.modelError) return null
      if (data.modelErrorCode === 'missing_credentials') return tr('imageConfig.missingCredentials')
      if (data.modelErrorCode === 'missing_base_url') return tr('imageConfig.missingBase')
      if (data.modelErrorCode === 'missing_api_key') return tr('imageConfig.missingApiKey')
      return tr('imageConfig.modelListFailed', { message: data.modelError })
    }

    function createOpenStore() {
      let open = false
      const listeners = new Set()
      return {
        get() {
          return open
        },
        set(next) {
          if (open === next) return
          open = next
          for (const listener of listeners) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    }

    function useOpenStore(store) {
      const [, forceRender] = useState(0)
      useEffect(() => store.subscribe(() => forceRender((value) => value + 1)), [store])
      return store.get()
    }

    function ImageSettingsTrigger({ store, t }) {
      const tr = typeof t === 'function' ? t : (key) => key
      const open = useOpenStore(store)
      return h(Fragment, null,
        h('style', null, CSS),
        h('button', {
          type: 'button',
          className: 'yiai-imgcfg-button',
          'aria-label': tr('imageConfig.button'),
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          onClick: () => { store.set(true) },
        },
        h('svg', {
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': true,
          focusable: false,
        },
        h('path', {
          d: 'M2 4h6M11 4h3M9 2v4M2 8h3M7 8h7M5 6v4M2 12h6M11 12h3M9 10v4',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinecap: 'round',
        }),
        ),
        h('span', null, tr('imageConfig.button')),
        ),
      )
    }

    function ImageSettingsDialog({ store, t }) {
      const tr = typeof t === 'function' ? t : (key) => key
      const open = useOpenStore(store)
      const [loading, setLoading] = useState(false)
      const [data, setData] = useState(null)
      const [form, setForm] = useState(null)
      const [loadError, setLoadError] = useState(null)
      const [saveError, setSaveError] = useState(null)
      const [saving, setSaving] = useState(false)
      const [saved, setSaved] = useState(false)
      const [refreshing, setRefreshing] = useState(false)
      const [refreshError, setRefreshError] = useState(null)
      const abortRef = useRef(null)
      const refreshAbortRef = useRef(null)
      const dialogRef = useRef(null)
      const draftsRef = useRef({})
      const headingId = useId()
      const subtitleId = useId()
      const feedbackId = useId()
      const modelId = useId()

      async function load() {
        abortRef.current?.abort()
        refreshAbortRef.current?.abort()
        refreshAbortRef.current = null
        const controller = new AbortController()
        abortRef.current = controller
        draftsRef.current = {}
        setLoading(true)
        setRefreshing(false)
        setRefreshError(null)
        setLoadError(null)
        setSaveError(null)
        setSaved(false)
        setData(null)
        setForm(null)
        try {
          const response = await fetch(CONFIG_ROUTE, {
            signal: controller.signal,
            cache: 'no-store',
            headers: { accept: 'application/json' },
          })
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(tr('imageConfig.sessionUnauthorized'))
          }
          if (!response.ok) {
            const detail = body && typeof body.error === 'string' && body.error
              ? body.error
              : tr('imageConfig.requestFailed', { status: response.status })
            throw new Error(detail)
          }
          if (!body || typeof body !== 'object') {
            throw new Error(tr('imageConfig.invalidResponse'))
          }
          setData(body)
          setForm(formFromData(body, body.defaultProfileId, body.defaultModel))
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setLoadError(tr('imageConfig.loadFailed', {
              message: error?.message || String(error),
            }))
          }
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null
            setLoading(false)
          }
        }
      }

      async function refreshModels() {
        if (saving || loading || refreshing) return
        refreshAbortRef.current?.abort()
        const controller = new AbortController()
        refreshAbortRef.current = controller
        setRefreshing(true)
        setRefreshError(null)
        try {
          const response = await fetch(CONFIG_ROUTE, {
            signal: controller.signal,
            cache: 'no-store',
            headers: { accept: 'application/json' },
          })
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(tr('imageConfig.sessionUnauthorized'))
          }
          if (!response.ok) {
            const detail = body && typeof body.error === 'string' && body.error
              ? body.error
              : tr('imageConfig.requestFailed', { status: response.status })
            throw new Error(detail)
          }
          if (!body || typeof body !== 'object') {
            throw new Error(tr('imageConfig.invalidResponse'))
          }
          if (body.modelError) {
            throw new Error(localModelError(body, tr) || String(body.modelError))
          }
          const nextModels = asArray(body.models).map((model) => ({ ...model }))
          const selectedModel = form?.model
          if (selectedModel && !nextModels.some((model) => model.id === selectedModel)) {
            const existing = modelOptionsFor(data).find((model) => model.id === selectedModel)
            if (existing) nextModels.push({ ...existing, notInList: true })
          }
          setData((current) => {
            if (!current) return { ...body, models: nextModels }
            return {
              ...current,
              models: nextModels,
              modelError: body.modelError,
              modelErrorCode: body.modelErrorCode,
              modelWarning: body.modelWarning,
              hasBase: body.hasBase,
              hasApiKey: body.hasApiKey,
            }
          })
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setRefreshError(tr('imageConfig.refreshFailed', {
              message: error?.message || String(error),
            }))
          }
        } finally {
          if (refreshAbortRef.current === controller) {
            refreshAbortRef.current = null
            setRefreshing(false)
          }
        }
      }

      useEffect(() => {
        if (!open) return undefined
        void load()
        return () => {
          abortRef.current?.abort()
          abortRef.current = null
          refreshAbortRef.current?.abort()
          refreshAbortRef.current = null
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const previous = document.activeElement
        dialogRef.current?.focus()
        return () => {
          if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
            previous.focus()
          }
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        function onKeyDown(event) {
          if (event.key === 'Escape' && event.isComposing) return
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!saving) closeDialog()
            return
          }
          if (event.key !== 'Tab') return
          const root = dialogRef.current
          if (!root) return
          const focusable = Array.from(root.querySelectorAll(
            'button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          )).filter((element) => element.getClientRects().length > 0)
          if (focusable.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const active = document.activeElement
          if (!active || !root.contains(active)) {
            event.preventDefault()
            if (event.shiftKey) last.focus()
            else first.focus()
            return
          }
          if (event.shiftKey && (active === first || active === root)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [open, saving])

      function closeDialog() {
        if (saving) return
        abortRef.current?.abort()
        abortRef.current = null
        refreshAbortRef.current?.abort()
        refreshAbortRef.current = null
        setLoading(false)
        setRefreshing(false)
        setRefreshError(null)
        setData(null)
        setForm(null)
        setLoadError(null)
        setSaveError(null)
        setSaved(false)
        draftsRef.current = {}
        store.set(false)
      }

      function markChanged() {
        setSaveError(null)
        setSaved(false)
      }

      function updateForm(patch) {
        setForm((current) => (current ? { ...current, ...patch } : current))
        markChanged()
      }

      function handleModelChange(event) {
        if (!data || !form) return
        const nextModel = event.target.value
        const currentProfileId = profileIdForModel(data, form.model)
        const nextProfileId = profileIdForModel(data, nextModel)
        if (currentProfileId === nextProfileId) {
          updateForm({ model: nextModel })
          return
        }
        draftsRef.current[currentProfileId] = form
        const draft = draftsRef.current[nextProfileId]
        setForm(draft ? { ...draft, model: nextModel } : formFromData(data, nextProfileId, nextModel))
        markChanged()
      }

      function handleModeChange(event) {
        if (!data || !form) return
        const mode = event.target.value
        const profile = profileFor(data, profileIdForModel(data, form.model))
        setForm((current) => {
          if (!current) return current
          const next = { ...current, sizeMode: mode }
          if (mode !== 'ratio') {
            next.aspect = ''
            next.resolution = ''
          }
          if (mode !== 'exact') next.size = ''
          if (mode === 'ratio') {
            if (!next.aspect) {
              next.aspect = profile.defaultAspect || asArray(profile.aspects)[0] || ''
            }
            if (!next.resolution) {
              next.resolution = profile.defaultResolution || asArray(profile.resolutions)[0] || ''
            }
          }
          return next
        })
        markChanged()
      }

      function handleBackgroundChange(event) {
        if (!data || !form) return
        const background = event.target.value
        const profile = profileFor(data, profileIdForModel(data, form.model))
        setForm((current) => {
          if (!current) return current
          const next = { ...current, background }
          const transparentFormats = asArray(profile.transparentOutputFormats)
          const allowed = background === 'transparent' && transparentFormats.length > 0
            ? transparentFormats
            : asArray(profile.outputFormatValues)
          if (next.outputFormat && allowed.length > 0 && !allowed.includes(next.outputFormat)) {
            next.outputFormat = allowed.includes('png') ? 'png' : ''
          }
          return next
        })
        markChanged()
      }

      async function save() {
        if (!data || !form || saving || refreshing) return
        if (!form.model) {
          setSaveError(tr('imageConfig.invalidResponse'))
          return
        }
        if (form.sizeMode === 'ratio' && !form.aspect && !form.resolution) {
          setSaveError(tr('imageConfig.ratioRequired'))
          return
        }
        if (form.sizeMode === 'exact' && !form.size.trim()) {
          setSaveError(tr('imageConfig.exactRequired'))
          return
        }
        const defaults = { mode: form.sizeMode }
        if (form.sizeMode === 'ratio') {
          if (form.aspect) defaults.aspect = form.aspect
          if (form.resolution) defaults.resolution = form.resolution
        }
        if (form.sizeMode === 'exact') defaults.size = form.size.trim()
        if (form.quality) defaults.quality = form.quality
        if (form.background) defaults.background = form.background
        if (form.outputFormat) defaults.output_format = form.outputFormat

        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        setSaving(true)
        setSaveError(null)
        setSaved(false)
        try {
          const response = await fetch(CONFIG_ROUTE, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              accept: 'application/json',
              'content-type': 'application/json',
            },
            body: JSON.stringify({ model: form.model, defaults }),
          })
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(tr('imageConfig.sessionUnauthorized'))
          }
          if (!response.ok) {
            const detail = body && typeof body.error === 'string' && body.error
              ? body.error
              : tr('imageConfig.requestFailed', { status: response.status })
            throw new Error(detail)
          }
          if (!body || typeof body !== 'object') {
            throw new Error(tr('imageConfig.invalidResponse'))
          }
          if (data) {
            const nextData = {
              ...data,
              defaultModel: body.defaultModel,
              defaultModelSource: body.defaultModelSource,
              defaultProfileId: body.defaultProfileId,
              defaultProfileLabel: body.defaultProfileLabel,
              generationDefaults: body.generationDefaults,
            }
            const nextForm = formFromData(nextData, body.defaultProfileId, body.defaultModel)
            setData(nextData)
            setForm(nextForm)
            draftsRef.current[body.defaultProfileId] = nextForm
          }
          setSaved(true)
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setSaveError(tr('imageConfig.saveFailed', {
              message: error?.message || String(error),
            }))
          }
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null
            setSaving(false)
          }
        }
      }

      function renderForm() {
        if (!data || !form) return null
        const modelOptions = modelOptionsFor(data)
        const modelInfo = modelOptions.find((model) => model.id === form.model)
        const profile = profileFor(data, modelInfo?.profileId || data.defaultProfileId)
        const qualityValues = uniqueStrings([
          ...asArray(profile.qualityValues),
          ...(form.quality ? [form.quality] : []),
        ])
        const transparentFormats = asArray(profile.transparentOutputFormats)
        const allowedOutputFormats = form.background === 'transparent' && transparentFormats.length > 0
          ? transparentFormats
          : asArray(profile.outputFormatValues)
        const outputFormatValues = uniqueStrings([
          ...allowedOutputFormats,
          ...(form.outputFormat ? [form.outputFormat] : []),
        ])
        const backgroundValues = uniqueStrings([
          ...asArray(profile.backgroundValues),
          ...(form.background ? [form.background] : []),
        ])
        const allowsRatio = Boolean(profile.supportsAspect && profile.supportsResolution)
        const modelError = localModelError(data, tr)
        const showNoModels = !modelError && (Boolean(data.modelWarning) || asArray(data.models).length === 0)
        const disabled = saving || loading || refreshing
        return h('div', { className: 'yiai-imgcfg-body' },
          h('div', { className: 'yiai-imgcfg-field' },
            h('label', {
              className: 'yiai-imgcfg-label',
              htmlFor: modelId,
            }, tr('imageConfig.model')),
            h('div', { className: 'yiai-imgcfg-controlrow' },
              h('select', {
                id: modelId,
                value: form.model,
                disabled,
                onChange: handleModelChange,
              }, modelOptions.map((model) => h('option', {
                key: model.id,
                value: model.id,
              }, modelOptionLabel(model, tr)))),
              h('button', {
                type: 'button',
                className: 'yiai-imgcfg-link',
                'aria-disabled': refreshing || undefined,
                disabled: loading || saving || undefined,
                onClick: () => { void refreshModels() },
              }, refreshing ? tr('imageConfig.refreshing') : tr('imageConfig.refreshModels')),
            ),
            refreshError
              ? h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-error',
                role: 'alert',
              }, refreshError)
              : null,
          ),
          data.defaultModelSource === 'default'
            ? h('p', { className: 'yiai-imgcfg-note' }, tr('imageConfig.modelNotChosen'))
            : null,
          modelError
            ? h('p', {
              className: 'yiai-imgcfg-note yiai-imgcfg-error',
              role: 'alert',
            }, modelError)
            : showNoModels
              ? h('p', { className: 'yiai-imgcfg-note yiai-imgcfg-warning' }, tr('imageConfig.noImageModels'))
              : null,
          h('div', { className: 'yiai-imgcfg-grid' },
            h('label', { className: 'yiai-imgcfg-field' },
              h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.sizeMode')),
              h('select', {
                value: form.sizeMode,
                disabled,
                'aria-describedby': saveError ? feedbackId : undefined,
                onChange: handleModeChange,
              },
              h('option', { value: 'none' }, tr('imageConfig.modeNone')),
              allowsRatio
                ? h('option', { value: 'ratio' }, tr('imageConfig.modeRatio'))
                : null,
              h('option', { value: 'exact' }, tr('imageConfig.modeExact')),
              ),
            ),
            form.sizeMode === 'ratio'
              ? h(Fragment, null,
                h('label', { className: 'yiai-imgcfg-field' },
                  h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.aspect')),
                  h('select', {
                    value: form.aspect,
                    disabled,
                    'aria-describedby': saveError ? feedbackId : undefined,
                    onChange: (event) => updateForm({ aspect: event.target.value }),
                  },
                  h('option', { value: '' }, tr('imageConfig.unset')),
                  asArray(profile.aspects).map((value) => h('option', {
                    key: value,
                    value,
                  }, value)),
                  ),
                ),
                h('label', { className: 'yiai-imgcfg-field' },
                  h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.resolution')),
                  h('select', {
                    value: form.resolution,
                    disabled,
                    'aria-describedby': saveError ? feedbackId : undefined,
                    onChange: (event) => updateForm({ resolution: event.target.value }),
                  },
                  h('option', { value: '' }, tr('imageConfig.unset')),
                  asArray(profile.resolutions).map((value) => h('option', {
                    key: value,
                    value,
                  }, value)),
                  ),
                ),
              )
              : null,
            form.sizeMode === 'exact'
              ? h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.size')),
                h('input', {
                  type: 'text',
                  value: form.size,
                  disabled,
                  'aria-describedby': saveError ? feedbackId : undefined,
                  placeholder: tr('imageConfig.sizePlaceholder'),
                  spellCheck: false,
                  autoComplete: 'off',
                  onChange: (event) => updateForm({ size: event.target.value }),
                }),
              )
              : null,
            profile.supportsQuality
              ? h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.quality')),
                h('select', {
                  value: form.quality,
                  disabled,
                  onChange: (event) => updateForm({ quality: event.target.value }),
                },
                h('option', { value: '' }, tr('imageConfig.unset')),
                qualityValues.map((value) => h('option', {
                  key: value,
                  value,
                }, value)),
                ),
              )
              : null,
            profile.supportsBackground
              ? h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.background')),
                h('select', {
                  value: form.background,
                  disabled,
                  onChange: handleBackgroundChange,
                },
                h('option', { value: '' }, tr('imageConfig.unset')),
                backgroundValues.map((value) => h('option', {
                  key: value,
                  value,
                }, value)),
                ),
              )
              : null,
            profile.supportsOutputFormat
              ? h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.outputFormat')),
                h('select', {
                  value: form.outputFormat,
                  disabled,
                  onChange: (event) => updateForm({ outputFormat: event.target.value }),
                },
                h('option', { value: '' }, tr('imageConfig.unset')),
                outputFormatValues.map((value) => h('option', {
                  key: value,
                  value,
                }, value)),
                ),
              )
              : null,
          ),
        )
      }

      if (!open) return null

      const isLoading = loading || (!data && !loadError)
      const content = isLoading
        ? h('div', { className: 'yiai-imgcfg-body' },
          h('div', {
            className: 'yiai-imgcfg-loading',
            role: 'status',
          }, tr('imageConfig.loading')),
        )
        : loadError
          ? h('div', { className: 'yiai-imgcfg-body' },
            h('p', {
              className: 'yiai-imgcfg-note yiai-imgcfg-error',
              role: 'alert',
            }, loadError),
            h('div', null,
              h('button', {
                type: 'button',
                className: 'yiai-imgcfg-link',
                onClick: () => {
                  dialogRef.current?.focus()
                  void load()
                },
              }, tr('imageConfig.retry')),
            ),
          )
          : renderForm()

      return h(Fragment, null,
        h('style', null, CSS),
        h('div', {
          className: 'yiai-imgcfg-overlay',
          onPointerDown: (event) => {
            if (event.target === event.currentTarget && !saving) closeDialog()
          },
        },
        h('section', {
          ref: dialogRef,
          className: 'yiai-imgcfg-modal',
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': headingId,
          'aria-describedby': subtitleId,
          'aria-busy': isLoading || saving || refreshing,
          tabIndex: -1,
        },
        h('div', { className: 'yiai-imgcfg-head' },
          h('div', { className: 'yiai-imgcfg-headtext' },
            h('h2', { id: headingId, className: 'yiai-imgcfg-title' }, tr('imageConfig.title')),
            h('p', { id: subtitleId, className: 'yiai-imgcfg-subtitle' }, tr('imageConfig.subtitle')),
          ),
          h('button', {
            type: 'button',
            className: 'yiai-imgcfg-close',
            'aria-label': tr('imageConfig.close'),
            disabled: saving,
            onClick: closeDialog,
          }, '×'),
        ),
        h('div', { className: 'yiai-imgcfg-scroll' }, content),
        saveError || saved
          ? h('div', { id: feedbackId, className: 'yiai-imgcfg-feedback' },
            saveError
              ? h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-error',
                role: 'alert',
              }, saveError)
              : null,
            saved
              ? h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-success',
                role: 'status',
              }, tr('imageConfig.saved'))
              : null,
          )
          : null,
        data && form
          ? h('div', { className: 'yiai-imgcfg-actions' },
            h('button', {
              type: 'button',
              className: 'yiai-imgcfg-cancel',
              disabled: saving,
              onClick: closeDialog,
            }, tr('imageConfig.cancel')),
            h('button', {
              type: 'button',
              className: 'yiai-imgcfg-save',
              'aria-disabled': saving || refreshing || undefined,
              disabled: refreshing || undefined,
              onClick: () => { void save() },
            }, saving ? tr('imageConfig.saving') : tr('imageConfig.save')),
          )
          : null,
        ),
        ),
      )
    }

    function videoModelOptionsFor(data) {
      return asArray(data?.models).filter((model) => model && typeof model.id === 'string')
    }

    function videoModelFor(data, modelId) {
      return videoModelOptionsFor(data).find((model) => model.id === modelId) || null
    }

    function videoModelLabel(model, tr) {
      const parts = [model.id]
      const label = model.familyLabel || model.providerLabel
      if (label) parts.push(label)
      let text = parts.join(' — ')
      if (model.unsupported) text += ` ${tr('videoConfig.unsupportedModel')}`
      else if (model.notInList) text += ` ${tr('videoConfig.notInList')}`
      return text
    }

    function videoFieldOptions(field, fieldName) {
      if (!field) return []
      return asArray(fieldName === 'aspect' ? (field.uiOptions || field.options) : field.options)
    }

    function normalizeVideoFormValue(field, fieldName, raw) {
      if (raw === undefined || raw === null || raw === '') return ''
      const text = String(raw)
      if (fieldName === 'duration') {
        const seconds = Number(text)
        if (!Number.isInteger(seconds)) return null
        if (seconds === -1) return field?.allowAuto ? '-1' : null
        if (Array.isArray(field?.values)) {
          return field.values.includes(seconds) ? String(seconds) : null
        }
        if (typeof field?.min === 'number' && seconds < field.min) return null
        if (typeof field?.max === 'number' && seconds > field.max) return null
        return String(seconds)
      }
      const options = videoFieldOptions(field, fieldName)
      if (options.length > 0) {
        const wanted = text.toLowerCase()
        return options.find((option) => String(option).toLowerCase() === wanted) || null
      }
      return text.trim()
    }

    function videoFormFromData(data, modelId) {
      const model = videoModelFor(data, modelId || data?.defaultModel || '')
      if (!model) {
        return { model: '', duration: '', resolution: '', aspect: '' }
      }
      if (!model.spec) {
        return { model: model.id, duration: '', resolution: '', aspect: '' }
      }
      const fields = model.spec.fields || {}
      const stored = data?.generationDefaults?.[model.id] || {}
      function valueFor(fieldName) {
        const field = fields[fieldName]
        const fromStored = normalizeVideoFormValue(field, fieldName, stored[fieldName])
        if (fromStored) return fromStored
        const suggested = normalizeVideoFormValue(field, fieldName, field?.suggested)
        if (suggested) return suggested
        const fallback = normalizeVideoFormValue(field, fieldName, field?.default)
        return fallback || ''
      }
      return {
        model: model.id,
        duration: valueFor('duration'),
        resolution: valueFor('resolution'),
        aspect: valueFor('aspect'),
      }
    }

    function localVideoModelError(data, tr) {
      if (!data?.modelError) return null
      if (data.modelErrorCode === 'missing_credentials') return tr('videoConfig.missingCredentials')
      if (data.modelErrorCode === 'missing_base_url') return tr('videoConfig.missingBase')
      if (data.modelErrorCode === 'missing_api_key') return tr('videoConfig.missingApiKey')
      return tr('videoConfig.modelListFailed', { message: data.modelError })
    }

    function videoFieldLabel(tr, key, field) {
      const base = tr(`videoConfig.${key}`)
      return field?.requiredForDefault ? `${base}${tr('videoConfig.requiredSuffix')}` : base
    }

    function videoDurationHint(field, tr) {
      if (!field) return ''
      const parts = []
      if (Array.isArray(field.values) && field.values.length > 0) {
        parts.push(tr('videoConfig.durationValues', { values: field.values.join(' / ') }))
      } else if (typeof field.min === 'number' && typeof field.max === 'number') {
        parts.push(tr('videoConfig.durationRange', { min: field.min, max: field.max }))
      }
      if (field.allowAuto) parts.push(tr('videoConfig.durationAuto'))
      return parts.join(' · ')
    }

    function videoNoteText(tr, key) {
      const id = `videoConfig.note-${key}`
      const text = tr(id)
      return typeof text === 'string' && text && text !== id ? text : ''
    }

    function VideoSettingsTrigger({ store, t }) {
      const tr = typeof t === 'function' ? t : (key) => key
      const open = useOpenStore(store)
      return h(Fragment, null,
        h('style', null, CSS),
        h('button', {
          type: 'button',
          className: 'yiai-imgcfg-button',
          'aria-label': tr('videoConfig.button'),
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          onClick: () => { store.set(true) },
        },
        h('svg', {
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': true,
          focusable: false,
        },
        h('rect', {
          x: 1.5,
          y: 3,
          width: 13,
          height: 10,
          rx: 2,
          stroke: 'currentColor',
          strokeWidth: 1.3,
        }),
        h('path', {
          d: 'M6.5 5.8v4.4L10.5 8z',
          fill: 'currentColor',
        }),
        ),
        h('span', null, tr('videoConfig.button')),
        ),
      )
    }

    function VideoSettingsDialog({ store, t }) {
      const tr = typeof t === 'function' ? t : (key) => key
      const open = useOpenStore(store)
      const [loading, setLoading] = useState(false)
      const [data, setData] = useState(null)
      const [form, setForm] = useState(null)
      const [loadError, setLoadError] = useState(null)
      const [saveError, setSaveError] = useState(null)
      const [saving, setSaving] = useState(false)
      const [saved, setSaved] = useState(false)
      const [refreshing, setRefreshing] = useState(false)
      const [refreshError, setRefreshError] = useState(null)
      const abortRef = useRef(null)
      const refreshAbortRef = useRef(null)
      const dialogRef = useRef(null)
      const draftsRef = useRef({})
      const headingId = useId()
      const subtitleId = useId()
      const feedbackId = useId()
      const modelId = useId()

      async function load() {
        abortRef.current?.abort()
        refreshAbortRef.current?.abort()
        refreshAbortRef.current = null
        const controller = new AbortController()
        abortRef.current = controller
        draftsRef.current = {}
        setLoading(true)
        setRefreshing(false)
        setRefreshError(null)
        setLoadError(null)
        setSaveError(null)
        setSaved(false)
        setData(null)
        setForm(null)
        try {
          const response = await fetch(VIDEO_CONFIG_ROUTE, {
            signal: controller.signal,
            cache: 'no-store',
            headers: { accept: 'application/json' },
          })
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(tr('videoConfig.sessionUnauthorized'))
          }
          if (!response.ok) {
            const detail = body && typeof body.error === 'string' && body.error
              ? body.error
              : tr('videoConfig.requestFailed', { status: response.status })
            throw new Error(detail)
          }
          if (!body || typeof body !== 'object') {
            throw new Error(tr('videoConfig.invalidResponse'))
          }
          setData(body)
          setForm(videoFormFromData(body, body.defaultModel))
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setLoadError(tr('videoConfig.loadFailed', {
              message: error?.message || String(error),
            }))
          }
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null
            setLoading(false)
          }
        }
      }

      async function refreshModels() {
        if (saving || loading || refreshing) return
        refreshAbortRef.current?.abort()
        const controller = new AbortController()
        refreshAbortRef.current = controller
        setRefreshing(true)
        setRefreshError(null)
        try {
          const response = await fetch(VIDEO_CONFIG_ROUTE, {
            signal: controller.signal,
            cache: 'no-store',
            headers: { accept: 'application/json' },
          })
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(tr('videoConfig.sessionUnauthorized'))
          }
          if (!response.ok) {
            const detail = body && typeof body.error === 'string' && body.error
              ? body.error
              : tr('videoConfig.requestFailed', { status: response.status })
            throw new Error(detail)
          }
          if (!body || typeof body !== 'object') {
            throw new Error(tr('videoConfig.invalidResponse'))
          }
          if (body.modelError) {
            throw new Error(localVideoModelError(body, tr) || String(body.modelError))
          }
          const nextModels = asArray(body.models).map((model) => ({ ...model }))
          const selectedModel = form?.model
          if (selectedModel && !nextModels.some((model) => model.id === selectedModel)) {
            const existing = videoModelFor(data, selectedModel)
            if (existing) nextModels.push({ ...existing, notInList: true })
          }
          setData((current) => {
            if (!current) return { ...body, models: nextModels }
            return {
              ...current,
              models: nextModels,
              modelError: body.modelError,
              modelErrorCode: body.modelErrorCode,
              modelWarning: body.modelWarning,
              hasBase: body.hasBase,
              hasApiKey: body.hasApiKey,
            }
          })
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setRefreshError(tr('videoConfig.refreshFailed', {
              message: error?.message || String(error),
            }))
          }
        } finally {
          if (refreshAbortRef.current === controller) {
            refreshAbortRef.current = null
            setRefreshing(false)
          }
        }
      }

      useEffect(() => {
        if (!open) return undefined
        void load()
        return () => {
          abortRef.current?.abort()
          abortRef.current = null
          refreshAbortRef.current?.abort()
          refreshAbortRef.current = null
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const previous = document.activeElement
        dialogRef.current?.focus()
        return () => {
          if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
            previous.focus()
          }
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        function onKeyDown(event) {
          if (event.key === 'Escape' && event.isComposing) return
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!saving) closeDialog()
            return
          }
          if (event.key !== 'Tab') return
          const root = dialogRef.current
          if (!root) return
          const focusable = Array.from(root.querySelectorAll(
            'button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          )).filter((element) => element.getClientRects().length > 0)
          if (focusable.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const active = document.activeElement
          if (!active || !root.contains(active)) {
            event.preventDefault()
            if (event.shiftKey) last.focus()
            else first.focus()
            return
          }
          if (event.shiftKey && (active === first || active === root)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [open, saving])

      function closeDialog() {
        if (saving) return
        abortRef.current?.abort()
        abortRef.current = null
        refreshAbortRef.current?.abort()
        refreshAbortRef.current = null
        setLoading(false)
        setRefreshing(false)
        setRefreshError(null)
        setData(null)
        setForm(null)
        setLoadError(null)
        setSaveError(null)
        setSaved(false)
        draftsRef.current = {}
        store.set(false)
      }

      function markChanged() {
        setSaveError(null)
        setSaved(false)
      }

      function updateForm(patch) {
        setForm((current) => (current ? { ...current, ...patch } : current))
        markChanged()
      }

      function handleModelChange(event) {
        if (!data || !form) return
        const nextModel = event.target.value
        if (form.model) draftsRef.current[form.model] = form
        const draft = draftsRef.current[nextModel]
        setForm(draft ? { ...draft, model: nextModel } : videoFormFromData(data, nextModel))
        markChanged()
      }

      async function save() {
        if (!data || !form || saving || refreshing) return
        if (!form.model) {
          setSaveError(tr('videoConfig.modelRequired'))
          return
        }
        const model = videoModelFor(data, form.model)
        const spec = model?.spec
        if (!spec) {
          setSaveError(tr('videoConfig.noSpec'))
          return
        }
        for (const fieldName of asArray(spec.requiredForDefault)) {
          if (!String(form[fieldName] ?? '').trim()) {
            const key = fieldName === 'duration'
              ? 'videoConfig.durationRequired'
              : fieldName === 'resolution'
                ? 'videoConfig.resolutionRequired'
                : 'videoConfig.aspectRequired'
            setSaveError(tr(key))
            return
          }
        }
        if (model.provider === 'minimax' && form.aspect === 'adaptive') {
          setSaveError(tr('videoConfig.aspectConcreteRequired'))
          return
        }
        const defaults = {}
        if (form.duration !== '') defaults.duration = String(form.duration).trim()
        if (form.resolution !== '') defaults.resolution = String(form.resolution).trim()
        if (form.aspect !== '') defaults.aspect = form.aspect

        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        setSaving(true)
        setSaveError(null)
        setSaved(false)
        try {
          const response = await fetch(VIDEO_CONFIG_ROUTE, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              accept: 'application/json',
              'content-type': 'application/json',
            },
            body: JSON.stringify({ model: form.model, defaults }),
          })
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(tr('videoConfig.sessionUnauthorized'))
          }
          if (!response.ok) {
            const detail = body && typeof body.error === 'string' && body.error
              ? body.error
              : tr('videoConfig.requestFailed', { status: response.status })
            throw new Error(detail)
          }
          if (!body || typeof body !== 'object') {
            throw new Error(tr('videoConfig.invalidResponse'))
          }
          const nextData = {
            ...data,
            defaultModel: body.defaultModel,
            defaultModelSource: body.defaultModelSource,
            generationDefaults: body.generationDefaults,
          }
          setData(nextData)
          setForm(videoFormFromData(nextData, body.defaultModel))
          draftsRef.current = {}
          setSaved(true)
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setSaveError(tr('videoConfig.saveFailed', {
              message: error?.message || String(error),
            }))
          }
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null
            setSaving(false)
          }
        }
      }

      function renderForm() {
        if (!data || !form) return null
        const models = videoModelOptionsFor(data)
        const model = videoModelFor(data, form.model)
        const spec = model?.spec || null
        const fields = spec?.fields || {}
        const modelError = localVideoModelError(data, tr)
        const showNoModels = !modelError && (Boolean(data.modelWarning) || models.length === 0)
        const disabled = saving || loading || refreshing
        const children = []

        children.push(
          h('div', { key: 'model', className: 'yiai-imgcfg-field' },
            h('label', {
              className: 'yiai-imgcfg-label',
              htmlFor: modelId,
            }, tr('videoConfig.model')),
            h('div', { className: 'yiai-imgcfg-controlrow' },
              h('select', {
                id: modelId,
                value: form.model,
                disabled,
                onChange: handleModelChange,
              },
              h('option', { value: '' }, tr('videoConfig.modelPlaceholder')),
              models.map((item) => h('option', {
                key: item.id,
                value: item.id,
              }, videoModelLabel(item, tr))),
              ),
              h('button', {
                type: 'button',
                className: 'yiai-imgcfg-link',
                'aria-disabled': refreshing || undefined,
                disabled: loading || saving || undefined,
                onClick: () => { void refreshModels() },
              }, refreshing ? tr('videoConfig.refreshing') : tr('videoConfig.refreshModels')),
            ),
            refreshError
              ? h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-error',
                role: 'alert',
              }, refreshError)
              : null,
          ),
        )

        if (!data.defaultModel) {
          children.push(h('p', {
            key: 'model-not-chosen',
            className: 'yiai-imgcfg-note',
          }, tr('videoConfig.modelNotChosen')))
        }

        if (modelError) {
          children.push(h('p', {
            key: 'model-error',
            className: 'yiai-imgcfg-note yiai-imgcfg-error',
            role: 'alert',
          }, modelError))
        } else if (showNoModels) {
          children.push(h('p', {
            key: 'no-models',
            className: 'yiai-imgcfg-note yiai-imgcfg-warning',
          }, tr('videoConfig.noVideoModels')))
        }

        if (!spec) {
          if (form.model) {
            children.push(h('p', {
              key: 'no-spec',
              className: 'yiai-imgcfg-note',
            }, tr('videoConfig.noSpec')))
          }
        } else {
          const durationField = fields.duration
          const resolutionField = fields.resolution
          const aspectField = fields.aspect
          const durationHint = videoDurationHint(durationField, tr)
          const resolutionOptions = asArray(resolutionField?.options)
          const aspectOptions = asArray(aspectField?.uiOptions || aspectField?.options)
          const describedBy = saveError ? feedbackId : undefined

          const durationControl = Array.isArray(durationField?.values)
            ? h('select', {
              value: form.duration,
              disabled,
              'aria-describedby': describedBy,
              onChange: (event) => updateForm({ duration: event.target.value }),
            },
            durationField.values.map((value) => h('option', {
              key: value,
              value: String(value),
            }, String(value))),
            )
            : h('input', {
              type: 'number',
              value: form.duration,
              disabled,
              step: 1,
              min: durationField?.allowAuto ? -1 : durationField?.min,
              max: durationField?.max,
              'aria-describedby': describedBy,
              onChange: (event) => updateForm({ duration: event.target.value }),
            })

          const resolutionControl = resolutionOptions.length > 0 && !resolutionField?.allowCustom
            ? h('select', {
              value: form.resolution,
              disabled,
              'aria-describedby': describedBy,
              onChange: (event) => updateForm({ resolution: event.target.value }),
            },
            resolutionOptions.map((value) => h('option', {
              key: value,
              value,
            }, value)),
            )
            : h('input', {
              type: 'text',
              value: form.resolution,
              disabled,
              spellCheck: false,
              autoComplete: 'off',
              placeholder: tr('videoConfig.resolutionPlaceholder'),
              'aria-describedby': describedBy,
              onChange: (event) => updateForm({ resolution: event.target.value }),
            })

          const aspectControl = aspectOptions.length > 0 && !aspectField?.allowCustom
            ? h('select', {
              value: form.aspect,
              disabled,
              'aria-describedby': describedBy,
              onChange: (event) => updateForm({ aspect: event.target.value }),
            },
            aspectField?.allowUnset ? h('option', { value: '' }, tr('videoConfig.unset')) : null,
            aspectOptions.map((value) => h('option', {
              key: value,
              value,
            }, value)),
            )
            : h('input', {
              type: 'text',
              value: form.aspect,
              disabled,
              spellCheck: false,
              autoComplete: 'off',
              'aria-describedby': describedBy,
              onChange: (event) => updateForm({ aspect: event.target.value }),
            })

          children.push(
            h('div', { key: 'fields', className: 'yiai-imgcfg-grid' },
              h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, videoFieldLabel(tr, 'duration', durationField)),
                durationControl,
                durationHint
                  ? h('span', { className: 'yiai-imgcfg-note' }, durationHint)
                  : null,
              ),
              h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, videoFieldLabel(tr, 'resolution', resolutionField)),
                resolutionControl,
              ),
              h('label', { className: 'yiai-imgcfg-field' },
                h('span', { className: 'yiai-imgcfg-label' }, videoFieldLabel(tr, 'aspect', aspectField)),
                aspectControl,
              ),
            ),
          )

        }

        return h('div', { className: 'yiai-imgcfg-body' }, children)
      }

      if (!open) return null

      const isLoading = loading || (!data && !loadError)
      const content = isLoading
        ? h('div', { className: 'yiai-imgcfg-body' },
          h('div', {
            className: 'yiai-imgcfg-loading',
            role: 'status',
          }, tr('videoConfig.loading')),
        )
        : loadError
          ? h('div', { className: 'yiai-imgcfg-body' },
            h('p', {
              className: 'yiai-imgcfg-note yiai-imgcfg-error',
              role: 'alert',
            }, loadError),
            h('div', null,
              h('button', {
                type: 'button',
                className: 'yiai-imgcfg-link',
                onClick: () => {
                  dialogRef.current?.focus()
                  void load()
                },
              }, tr('videoConfig.retry')),
            ),
          )
          : renderForm()

      return h(Fragment, null,
        h('style', null, CSS),
        h('div', {
          className: 'yiai-imgcfg-overlay',
          onPointerDown: (event) => {
            if (event.target === event.currentTarget && !saving) closeDialog()
          },
        },
        h('section', {
          ref: dialogRef,
          className: 'yiai-imgcfg-modal',
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': headingId,
          'aria-describedby': subtitleId,
          'aria-busy': isLoading || saving || refreshing,
          tabIndex: -1,
        },
        h('div', { className: 'yiai-imgcfg-head' },
          h('div', { className: 'yiai-imgcfg-headtext' },
            h('h2', { id: headingId, className: 'yiai-imgcfg-title' }, tr('videoConfig.title')),
            h('p', { id: subtitleId, className: 'yiai-imgcfg-subtitle' }, tr('videoConfig.subtitle')),
          ),
          h('button', {
            type: 'button',
            className: 'yiai-imgcfg-close',
            'aria-label': tr('videoConfig.close'),
            disabled: saving,
            onClick: closeDialog,
          }, '×'),
        ),
        h('div', { className: 'yiai-imgcfg-scroll' }, content),
        saveError || saved
          ? h('div', { id: feedbackId, className: 'yiai-imgcfg-feedback' },
            saveError
              ? h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-error',
                role: 'alert',
              }, saveError)
              : null,
            saved
              ? h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-success',
                role: 'status',
              }, tr('videoConfig.saved'))
              : null,
          )
          : null,
        data && form
          ? h('div', { className: 'yiai-imgcfg-actions' },
            h('button', {
              type: 'button',
              className: 'yiai-imgcfg-cancel',
              disabled: saving,
              onClick: closeDialog,
            }, tr('videoConfig.cancel')),
            h('button', {
              type: 'button',
              className: 'yiai-imgcfg-save',
              'aria-disabled': saving || refreshing || undefined,
              disabled: refreshing || undefined,
              onClick: () => { void save() },
            }, saving ? tr('videoConfig.saving') : tr('videoConfig.save')),
          )
          : null,
        ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const imageStore = createOpenStore()
        const videoStore = createOpenStore()
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'yiai-tools: config dictionaries')
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'yiai-tools-settings',
          order: 20,
          locale: NS,
          inject: () => ({ store: imageStore }),
        }, ImageSettingsTrigger))
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'yiai-tools-video-settings',
          order: 21,
          locale: NS,
          inject: () => ({ store: videoStore }),
        }, VideoSettingsTrigger))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'yiai-tools-settings-dialog',
          locale: NS,
          inject: () => ({ store: imageStore }),
        }, ImageSettingsDialog))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'yiai-tools-video-settings-dialog',
          locale: NS,
          inject: () => ({ store: videoStore }),
        }, VideoSettingsDialog))
      },
    }
  },
})
