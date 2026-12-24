window.__ModuleLoader__.load({
  id: 'yiai-tools',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { Fragment, useEffect, useId, useRef, useState } = React

    const NS = 'yiai-tools'
    const CONFIG_ROUTE = 'yiai-tools/config'
    const VIDEO_CONFIG_ROUTE = 'yiai-tools/video-config'
    const WORKBENCH_ROUTE = 'yiai-tools/workbench'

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
      'workbench.title': 'YiAI 工作台',
      'workbench.tab': 'YiAI 工作台',
      'workbench.subtitle': '在画布上组织图片；加入参考图即可改图，未选参考图时直接文生图。',
      'workbench.refresh': '刷新图库',
      'workbench.refreshing': '刷新中…',
      'workbench.loadingLibrary': '正在读取图库…',
      'workbench.library': '最近生成',
      'workbench.libraryCount': '共 {count} 张',
      'workbench.libraryTruncated': '仅显示最近 {count} 张',
      'workbench.libraryEmpty': '还没有可读取的生成图片。可以在右侧生成，结果会保存到当前工作区的 yiai-image-gen 目录。',
      'workbench.libraryLoadFailed': '读取图库失败：{message}',
      'workbench.resizeLibrary': '调整最近生成区域的宽度',
      'workbench.download': '下载',
      'workbench.downloadImage': '下载图片',
      'workbench.downloadSaved': '图片已保存：{name}',
      'workbench.downloadSaveFailed': '保存图片失败：{message}',
      'workbench.addToCanvas': '加入画布',
      'workbench.addAsReference': '作参考',
      'workbench.alreadyOnCanvas': '已在画布',
      'workbench.sourceUpload': '参考图',
      'workbench.sourceGenerated': '生成图',
      'workbench.referenceNotEligible': '仅不超过 20MB 的 PNG、JPEG、WebP 可作参考',
      'workbench.canvas': '画布',
      'workbench.canvasHint': '点击选择，Ctrl / ⌘ / Shift 可多选；拖动图片移动，拖动空白平移，滚轮缩放。',
      'workbench.canvasTools': '画布操作',
      'workbench.canvasEmptyTitle': '把图片放到这里',
      'workbench.canvasEmptyBody': '从左侧加入生成图片，或在右侧上传参考图。',
      'workbench.selectedCount': '已选 {count} 张',
      'workbench.addSelectedAsReference': '加入参考',
      'workbench.removeSelected': '移除所选',
      'workbench.zoomIn': '放大',
      'workbench.zoomOut': '缩小',
      'workbench.zoomReset': '重置视图',
      'workbench.fitView': '适应全部',
      'workbench.imageUnavailable': '图片不可读取',
      'workbench.assetAlt': '工作台图片',
      'workbench.selectAsset': '选择图片',
      'workbench.imageReferenceCount': '{count} 张参考图',
      'workbench.unsupportedReference': '所选图片中有非 PNG、JPEG、WebP 或超过 20MB 的图片，无法作为参考。',
      'workbench.uploading': '上传中…',
      'workbench.uploadReference': '上传参考图',
      'workbench.uploadHint': 'PNG、JPEG 或 WebP，单张不超过 20MB',
      'workbench.uploadFailed': '上传失败：{message}',
      'workbench.uploadTooLarge': '参考图超过 {mb}MB 上限。',
      'workbench.configLoadFailed': '读取生图配置失败：{message}',
      'workbench.configLoading': '正在读取生图配置…',
      'workbench.compose': '生成 / 修改图片',
      'workbench.references': '参考图',
      'workbench.referencesEmpty': '未选择参考图，提交将按文生图处理。',
      'workbench.referencesHint': '按编号顺序发送；无参考图时按文生图处理。',
      'workbench.moveUp': '上移',
      'workbench.moveDown': '下移',
      'workbench.removeReference': '移出参考',
      'workbench.prompt': '提示词',
      'workbench.promptPlaceholder': '描述要生成的画面，或说明要如何修改参考图…',
      'workbench.model': '模型',
      'workbench.modelUnavailable': '当前没有可用的生图模型。',
      'workbench.ratio': '比例',
      'workbench.resolution': '分辨率',
      'workbench.size': '精确尺寸',
      'workbench.sizePlaceholder': '例如 1024x1536、auto',
      'workbench.quality': '质量',
      'workbench.background': '背景',
      'workbench.outputFormat': '输出格式',
      'workbench.moreOptions': '更多参数',
      'workbench.defaultOption': '不指定',
      'workbench.defaultOptionHint': '留空时，文生图会套用已保存的默认生图参数；改图不会自动套用。',
      'workbench.count': '数量',
      'workbench.countHint': '每张都是一次独立的付费请求，将按顺序发送；最多 {max} 张。',
      'workbench.submit': '提交生成',
      'workbench.submitting': '正在提交…',
      'workbench.submitWaiting': '正在创建任务…',
      'workbench.missingCredentials': '请先在「生图配置」中配置 YiAI 网关地址和 API Key。',
      'workbench.modelListWarning': '模型列表读取失败，仍可使用当前模型提交：{message}',
      'workbench.modeText': '文生图',
      'workbench.modeEditText': '图生图 · {count} 张参考图',
      'workbench.sizeConflict': '精确尺寸不能与比例或分辨率同时指定。',
      'workbench.promptRequired': '请填写提示词。',
      'workbench.submitFailed': '提交失败：{message}',
      'workbench.storageRequired': '无法保存提交记录；为避免重复付费，尚未发送请求。请清理浏览器存储空间后重试。',
      'workbench.retrySame': '重新提交此请求',
      'workbench.retrySameHint': '只会用已保存的同一提交编号重发原请求，不会创建第二次付费任务。若结果仍未确认，请先到 CLI 检查任务记录。',
      'workbench.pendingUnavailable': '已保存的待确认提交缺少完整的请求信息，不能重新发送；请保留该记录并用 CLI --job-status 检查，不要新建提交。',
      'workbench.paidNotice': '提交会调用 YiAI 生图并可能产生费用；每个数量都是独立请求。付费请求不会自动重试。',
      'workbench.maxCountError': '数量必须是 1 到 {max} 之间的整数。',
      'workbench.requestFailed': '请求失败（HTTP {status}）',
      'workbench.invalidResponse': '工作台接口返回了无效内容。',
      'workbench.networkFailed': '网络请求失败：{message}',
      'workbench.jobTitle': '任务进度',
      'workbench.jobId': '任务 {id}',
      'workbench.jobPreparing': '正在创建任务记录…',
      'workbench.jobProgress': '已完成 {done} / {total}',
      'workbench.jobKeepsRunning': '任务在后台继续；可以切换视图，重新打开本会话工作台后会继续查询。',
      'workbench.jobInterrupted': '任务记录仍有未完成项，但当前宿主已不再执行它。可能已经产生费用；不要自动重发，可用 CLI --job-status 查看记录。',
      'workbench.jobPollFailed': '查询任务进度失败：{message}',
      'workbench.jobRefresh': '重新查询',
      'workbench.jobQueryOnly': '重新查询只读取任务记录，不会重发生成请求。',
      'workbench.jobMissing': '找不到任务记录（HTTP 404）。请到 CLI 用 --job-status 检查。',
      'workbench.jobHasResults': '{count} 张已保存的图片已加入画布。',
      'workbench.jobPartialFailure': '任务未全部成功。请检查各项状态；未保存的请求不要自动重发。',
      'workbench.jobPendingDownload': '仍有 {count} 张图片待下载；可用 CLI 的 --retry-download 免费恢复。',
      'workbench.jobSavedAll': '{count} 张图片已保存并加入画布。',
      'workbench.jobSavedUnavailable': '任务记录里有已保存的图片，但当前工作台无法读取它们。',
      'workbench.state.queued': '排队中',
      'workbench.state.sending': '请求已发出，等待结果',
      'workbench.state.responded': '已收到响应，正在保存图片',
      'workbench.state.saved': '已保存',
      'workbench.state.not-sent': '未发出（不会扣费）',
      'workbench.state.rejected': '网关拒绝（HTTP {status}）；请修正后再操作',
      'workbench.state.unknown': '状态未知，可能已扣费；不要自动重发',
      'workbench.state.billed-not-saved': '已生成但未全部保存；不要自动重发',
      'workbench.state.empty-result': '网关未返回图片；可能已扣费，不要自动重发',
      'workbench.state.other': '状态：{state}',
      'workbench.maskOpen': '标注修改区域',
      'workbench.markupOpen': '标注编辑',
      'workbench.markupHint': '在图片上画圈或涂色标出要修改的区域，GPT Image 2.6 会使用标注图层。',
      'workbench.maskContinue': '继续标注',
      'workbench.maskEditing': '正在标注…',
      'workbench.maskLoading': '正在读取参考图尺寸…',
      'workbench.maskLoadFailed': '无法打开这张参考图的标注：{message}',
      'workbench.maskReadFailed': '参考图无法读取，不能标注。',
      'workbench.maskTooLarge': '图片尺寸 {width}×{height} 超过标注上限（最长边 {max} 像素）。请先缩小参考图。',
      'workbench.maskEditorTitle': '局部改图 · 标注区域仅用于第 1 张参考图',
      'workbench.maskHint': '用画笔涂抹要修改的地方。只有涂抹范围（导出遮罩时会对应透明通道）交给模型重绘，其余原图像素保持不变；用擦除可取消标记。',
      'workbench.maskBrushTool': '画笔',
      'workbench.maskEraserTool': '擦除',
      'workbench.maskBrushSize': '笔刷大小 {size}px',
      'workbench.maskBrushLabel': '笔刷大小',
      'workbench.maskBrushPx': '{size} 像素',
      'workbench.maskUndo': '撤销',
      'workbench.maskRedo': '重做',
      'workbench.maskClear': '清除标记',
      'workbench.maskDone': '完成标注',
      'workbench.maskReady': '已标记要修改的区域。仅第 1 张参考图的白色涂抹区域会被重绘。',
      'workbench.maskNoMarks': '还没有标记区域；请先把要修改的地方涂成白色。',
      'workbench.maskEmpty': '当前没有可修改的标记区域。请继续用画笔涂抹，或点「清除标记」后按普通改图提交。',
      'workbench.maskAttached': '已附加局部遮罩：仅修改第 1 张参考图中的标记区域。',
      'workbench.maskPending': '待确认的请求已保存原遮罩快照；重新提交只复用该请求，不会改用当前涂抹。',
      'workbench.maskModelUnsupported': '当前模型暂不支持此局部遮罩路径。GPT Image 2.6 请使用标注编辑。',
      'workbench.maskModelHint': '当前模型暂不支持此局部遮罩路径；GPT Image 2.6 请使用标注编辑。',
      'workbench.maskNeedReference': '先添加一张参考图，再标注要修改的区域。',
      'workbench.maskPreparing': '正在保存遮罩…',
      'workbench.maskUploadFailed': '保存遮罩失败：{message}',
      'workbench.maskRequired': '已标记局部修改区域，请先完成遮罩保存，或清除标记后再提交。',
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
      'workbench.title': 'YiAI workbench',
      'workbench.tab': 'YiAI workbench',
      'workbench.subtitle': 'Arrange images on the canvas. Add references to edit; with none selected, submissions are text-to-image.',
      'workbench.refresh': 'Refresh library',
      'workbench.refreshing': 'Refreshing…',
      'workbench.loadingLibrary': 'Loading library…',
      'workbench.library': 'Recent generations',
      'workbench.libraryCount': '{count} total',
      'workbench.libraryTruncated': 'Showing the newest {count} images',
      'workbench.libraryEmpty': 'No readable generated images yet. Images generated here are saved to yiai-image-gen in this workspace.',
      'workbench.libraryLoadFailed': 'Failed to load the library: {message}',
      'workbench.resizeLibrary': 'Resize the recent generations area',
      'workbench.download': 'Download',
      'workbench.downloadImage': 'Download image',
      'workbench.downloadSaved': 'Image saved: {name}',
      'workbench.downloadSaveFailed': 'Could not save the image: {message}',
      'workbench.addToCanvas': 'Add to canvas',
      'workbench.addAsReference': 'Use as reference',
      'workbench.alreadyOnCanvas': 'On canvas',
      'workbench.sourceUpload': 'Reference',
      'workbench.sourceGenerated': 'Generated',
      'workbench.referenceNotEligible': 'Only PNG, JPEG or WebP up to 20MB can be references',
      'workbench.canvas': 'Canvas',
      'workbench.canvasHint': 'Click to select; Ctrl / ⌘ / Shift selects multiple. Drag images to move them, drag empty space to pan, and use the wheel to zoom.',
      'workbench.canvasTools': 'Canvas actions',
      'workbench.canvasEmptyTitle': 'Place images here',
      'workbench.canvasEmptyBody': 'Add generated images from the left, or upload references here.',
      'workbench.selectedCount': '{count} selected',
      'workbench.addSelectedAsReference': 'Add as references',
      'workbench.removeSelected': 'Remove selected',
      'workbench.zoomIn': 'Zoom in',
      'workbench.zoomOut': 'Zoom out',
      'workbench.zoomReset': 'Reset view',
      'workbench.fitView': 'Fit all',
      'workbench.imageUnavailable': 'Image unavailable',
      'workbench.assetAlt': 'Workbench image',
      'workbench.selectAsset': 'Select image',
      'workbench.imageReferenceCount': '{count} reference images',
      'workbench.unsupportedReference': 'Some selected images are not PNG, JPEG or WebP, or exceed 20MB, and cannot be used as references.',
      'workbench.uploading': 'Uploading…',
      'workbench.uploadReference': 'Upload reference',
      'workbench.uploadHint': 'PNG, JPEG or WebP, up to 20MB each',
      'workbench.uploadFailed': 'Upload failed: {message}',
      'workbench.uploadTooLarge': 'The reference exceeds the {mb}MB limit.',
      'workbench.configLoadFailed': 'Failed to load image settings: {message}',
      'workbench.configLoading': 'Loading image settings…',
      'workbench.compose': 'Generate or edit an image',
      'workbench.references': 'References',
      'workbench.referencesEmpty': 'No references selected; this will be a text-to-image request.',
      'workbench.referencesHint': 'Sent in numbered order. Without references, it is text-to-image.',
      'workbench.moveUp': 'Move up',
      'workbench.moveDown': 'Move down',
      'workbench.removeReference': 'Remove from references',
      'workbench.prompt': 'Prompt',
      'workbench.promptPlaceholder': 'Describe the image to generate, or how to change the reference images…',
      'workbench.model': 'Model',
      'workbench.modelUnavailable': 'No image model is available.',
      'workbench.ratio': 'Aspect ratio',
      'workbench.resolution': 'Resolution',
      'workbench.size': 'Exact size',
      'workbench.sizePlaceholder': 'e.g. 1024x1536 or auto',
      'workbench.quality': 'Quality',
      'workbench.background': 'Background',
      'workbench.outputFormat': 'Output format',
      'workbench.moreOptions': 'More parameters',
      'workbench.defaultOption': 'Not set',
      'workbench.defaultOptionHint': 'When left blank, text-to-image uses saved default generation parameters; edits do not apply those defaults.',
      'workbench.count': 'Count',
      'workbench.countHint': 'Each image is a separate paid request, submitted sequentially; at most {max}.',
      'workbench.submit': 'Generate',
      'workbench.submitting': 'Submitting…',
      'workbench.submitWaiting': 'Creating task…',
      'workbench.missingCredentials': 'Configure the YiAI gateway URL and API key in Image settings first.',
      'workbench.modelListWarning': 'Failed to load the model list; the current model can still be submitted: {message}',
      'workbench.modeText': 'Text to image',
      'workbench.modeEditText': 'Image to image · {count} reference images',
      'workbench.sizeConflict': 'Exact size cannot be combined with an aspect ratio or resolution.',
      'workbench.promptRequired': 'Enter a prompt.',
      'workbench.submitFailed': 'Submission failed: {message}',
      'workbench.storageRequired': 'Could not save the submission record. No request was sent because a retry could cause a duplicate charge. Free some browser storage and try again.',
      'workbench.retrySame': 'Resend this request',
      'workbench.retrySameHint': 'Resends the saved request with the same submission ID, never a second paid task. If its outcome is still unknown, check the job record with the CLI first.',
      'workbench.pendingUnavailable': 'The saved unconfirmed submission is missing its request details and cannot be resent. Keep this record and check it with CLI --job-status; do not start a new submission.',
      'workbench.paidNotice': 'Submitting calls YiAI generation and may incur charges; every count is a separate request. Paid requests are never retried automatically.',
      'workbench.maxCountError': 'Count must be a whole number from 1 to {max}.',
      'workbench.requestFailed': 'Request failed (HTTP {status})',
      'workbench.invalidResponse': 'The workbench endpoint returned an invalid response.',
      'workbench.networkFailed': 'Network request failed: {message}',
      'workbench.jobTitle': 'Task progress',
      'workbench.jobId': 'Task {id}',
      'workbench.jobPreparing': 'Creating the task record…',
      'workbench.jobProgress': 'Completed {done} / {total}',
      'workbench.jobKeepsRunning': 'The task continues in the background. You can switch views; reopening this session’s workbench resumes status checks.',
      'workbench.jobInterrupted': 'The task record still shows unfinished items, but this host is no longer running it. Charges may already have occurred; do not retry automatically. Use CLI --job-status to inspect the record.',
      'workbench.jobPollFailed': 'Failed to check task progress: {message}',
      'workbench.jobRefresh': 'Check again',
      'workbench.jobQueryOnly': 'Checking again only reads the task record and never resends an image request.',
      'workbench.jobMissing': 'Task record not found (HTTP 404). Use CLI --job-status to inspect it.',
      'workbench.jobHasResults': '{count} saved images have been added to the canvas.',
      'workbench.jobPartialFailure': 'The task did not fully succeed. Review each item; do not automatically resend unsaved requests.',
      'workbench.jobPendingDownload': '{count} images still need downloading; use CLI --retry-download for a free recovery.',
      'workbench.jobSavedAll': '{count} images saved and added to the canvas.',
      'workbench.jobSavedUnavailable': 'The task record has saved images, but this workbench cannot read them.',
      'workbench.state.queued': 'Queued',
      'workbench.state.sending': 'Request sent; awaiting a result',
      'workbench.state.responded': 'Response received; saving images',
      'workbench.state.saved': 'Saved',
      'workbench.state.not-sent': 'Not sent (no charge)',
      'workbench.state.rejected': 'Gateway rejected the request (HTTP {status}); fix it before trying again',
      'workbench.state.unknown': 'Status unknown; charges may apply. Do not resend automatically',
      'workbench.state.billed-not-saved': 'Generated but not fully saved; do not resend automatically',
      'workbench.state.empty-result': 'Gateway returned no images; charges may apply. Do not resend automatically',
      'workbench.state.other': 'Status: {state}',
      'workbench.maskOpen': 'Mark edit area',
      'workbench.markupOpen': 'Markup edit',
      'workbench.markupHint': 'Draw over the area to change; GPT Image 2.6 will use the markup layer.',
      'workbench.maskContinue': 'Edit mask',
      'workbench.maskEditing': 'Annotating…',
      'workbench.maskLoading': 'Reading reference dimensions…',
      'workbench.maskLoadFailed': 'Could not open the annotation for this reference: {message}',
      'workbench.maskReadFailed': 'The reference image could not be loaded, so it cannot be annotated.',
      'workbench.maskTooLarge': 'The image is {width}×{height}, above the annotation limit ({max} pixels on the longest side). Resize the reference first.',
      'workbench.maskEditorTitle': 'Local edit · marks apply only to reference 1',
      'workbench.maskHint': 'Paint over what should change. Only the painted region (transparent in the exported mask) is sent for inpainting; everything else stays protected. Use Eraser to remove marks.',
      'workbench.maskBrushTool': 'Brush',
      'workbench.maskEraserTool': 'Eraser',
      'workbench.maskBrushSize': 'Brush size {size}px',
      'workbench.maskBrushLabel': 'Brush size',
      'workbench.maskBrushPx': '{size} pixels',
      'workbench.maskUndo': 'Undo',
      'workbench.maskRedo': 'Redo',
      'workbench.maskClear': 'Clear marks',
      'workbench.maskDone': 'Done annotating',
      'workbench.maskReady': 'The edit area is marked. Only the white painted area on reference 1 will be repainted.',
      'workbench.maskNoMarks': 'No region is marked yet. Paint the area to change in white.',
      'workbench.maskEmpty': 'There is no marked edit area right now. Paint an area, or clear the marks to submit an ordinary image edit.',
      'workbench.maskAttached': 'A local mask is attached: only the marked area on reference 1 will change.',
      'workbench.maskPending': 'The unconfirmed request keeps its saved mask snapshot. Resending reuses that exact request and never uses the current painting.',
      'workbench.maskModelUnsupported': 'This model does not support the current mask path. Use markup editing with GPT Image 2.6.',
      'workbench.maskModelHint': 'This model does not support the current mask path; use markup editing with GPT Image 2.6.',
      'workbench.maskNeedReference': 'Add a reference before marking an area to edit.',
      'workbench.maskPreparing': 'Saving mask…',
      'workbench.maskUploadFailed': 'Could not save the mask: {message}',
      'workbench.maskRequired': 'A local edit area is marked. Save the mask first, or clear the marks before submitting.',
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
/* The workbench brings its own composer on the right. While this view is
   mounted, hide the host's separate chat input beneath it and opt into the
   host's full-bleed view layout. Switching views unmounts both the marker and
   this rule, restoring the chat input automatically. */
[data-conversation-content]:has([data-yiai-workbench]) [data-composer-seat] {
  display: none;
}
.yiai-wb {
  position: relative;
  isolation: isolate;
  /* The host pane does not give this tab a resolvable height; size
     containment makes the percentage height resolve to the pane instead
     of growing to fit the canvas and pushing the composer off-screen. */
  contain: size;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.45;
}
.yiai-wb *,
.yiai-wb *::before,
.yiai-wb *::after {
  box-sizing: border-box;
}
.yiai-wb button,
.yiai-wb input,
.yiai-wb select,
.yiai-wb textarea {
  font: inherit;
}
.yiai-wb button {
  cursor: pointer;
}
.yiai-wb button:disabled {
  cursor: default;
  opacity: 0.55;
}
.yiai-wb :focus-visible {
  outline: 2px solid var(--dsw-alias-link);
  outline-offset: 1px;
}
.yiai-wb-head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-heading {
  flex: 1;
  min-width: 0;
}
.yiai-wb-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
}
.yiai-wb-subtitle {
  margin: 2px 0 0;
  overflow: hidden;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.yiai-wb-body {
  --yiai-wb-library-width: 320px;
  display: grid;
  flex: 1;
  grid-template-columns: minmax(176px, min(var(--yiai-wb-library-width), 42%)) minmax(0, 1fr) minmax(272px, 322px);
  min-width: 0;
  min-height: 0;
}
.yiai-wb-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--dsw-alias-bg-layer-1);
}
.yiai-wb-library {
  position: relative;
  border-right: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-library-resizer {
  position: absolute;
  z-index: 4;
  top: 0;
  right: -5px;
  bottom: 0;
  width: 10px;
  cursor: col-resize;
  touch-action: none;
}
.yiai-wb-library-resizer::after {
  position: absolute;
  top: 50%;
  left: 4px;
  width: 2px;
  height: 32px;
  border-radius: 999px;
  background: var(--dsw-alias-border-l3);
  content: '';
  opacity: 0.6;
  transform: translateY(-50%);
}
.yiai-wb-library-resizer:hover::after,
.yiai-wb-library-resizer:focus-visible::after,
.yiai-wb-library-resizer.is-active::after {
  background: var(--dsw-alias-brand-primary);
  opacity: 1;
}
.yiai-wb-composer {
  overflow-y: auto;
  border-left: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-panehead {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px 8px;
}
.yiai-wb-paneTitle {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
}
.yiai-wb-count {
  margin-left: 5px;
  color: var(--dsw-alias-label-tertiary);
  font-weight: 400;
}
.yiai-wb-libraryList {
  flex: 1;
  min-height: 0;
  padding: 0 10px 12px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.yiai-wb-libraryRows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  align-content: start;
  gap: 8px;
}
.yiai-wb-pad {
  padding: 0 2px;
}
.yiai-wb-lib-item {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 6px;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-2);
}
.yiai-wb-lib-thumb {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-base);
}
.yiai-wb-lib-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.yiai-wb-lib-download {
  position: absolute;
  z-index: 1;
  top: 5px;
  right: 5px;
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 1px 7px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  line-height: 16px;
  text-decoration: none;
  white-space: nowrap;
}
@media (hover: hover) {
  .yiai-wb-lib-download:hover {
    border-color: var(--dsw-alias-brand-primary);
    color: var(--dsw-alias-brand-primary);
  }
}
.yiai-wb-broken-label {
  padding: 4px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  text-align: center;
}
.yiai-wb-lib-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 17px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.yiai-wb-badge {
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.yiai-wb-lib-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(56px, 1fr));
  gap: 5px;
}
.yiai-wb .yiai-wb-lib-actions .yiai-wb-button {
  min-height: 26px;
  padding: 2px 5px;
  font-size: 11px;
}
.yiai-wb-upload {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-file {
  display: none;
}
.yiai-wb-hint {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.yiai-wb-warning {
  margin: 0;
  color: var(--dsw-alias-state-warn-label);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-success {
  margin: 0;
  color: var(--dsw-alias-state-success-primary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-error {
  margin: 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.yiai-wb-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 28px;
  padding: 3px 9px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
}
.yiai-wb-button-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
  font-weight: 600;
}
.yiai-wb-button-subtle {
  border-color: transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
}
.yiai-wb .yiai-wb-button-subtle {
  min-height: 24px;
  padding: 1px 4px;
  font-size: 11px;
}
@media (hover: hover) {
  .yiai-wb-button:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .yiai-wb-button-primary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
  .yiai-wb-button-subtle:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.yiai-wb-upload .yiai-wb-button {
  width: 100%;
}
.yiai-wb-spinner {
  display: inline-block;
  flex: none;
  width: 14px;
  height: 14px;
  border: 2px solid var(--dsw-alias-border-l2);
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: yiai-wb-spin 0.8s linear infinite;
}
@keyframes yiai-wb-spin {
  to { transform: rotate(360deg); }
}
.yiai-wb-working {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-canvas {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: var(--dsw-alias-bg-base);
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.yiai-wb-canvas.is-panning {
  cursor: grabbing;
}
.yiai-wb-world {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
}
.yiai-wb-node {
  position: absolute;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-2);
  cursor: grab;
  user-select: none;
}
.yiai-wb-node:active {
  cursor: grabbing;
}
.yiai-wb-node.is-selected {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.yiai-wb-node img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 360px;
  background: var(--dsw-alias-bg-base);
  object-fit: contain;
  pointer-events: none;
}
.yiai-wb-node-broken {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 140px;
  padding: 12px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  text-align: center;
}
.yiai-wb-node-caption {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 5px 8px;
  overflow: hidden;
  border-top: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.yiai-wb-node-caption-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.yiai-wb-node-download {
  flex: none;
  padding: 0 4px;
  border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-link);
  text-decoration: none;
}
@media (hover: hover) {
  .yiai-wb-node-download:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.yiai-wb-canvas-top {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  max-width: calc(100% - 24px);
  pointer-events: none;
}
.yiai-wb-canvas-top > * {
  pointer-events: auto;
}
.yiai-wb-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 5px 7px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-toolbar-hint {
  display: block;
  max-width: 430px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
}
.yiai-wb-toolbar-error {
  display: block;
  max-width: 430px;
  color: var(--dsw-alias-state-error-primary);
}
.yiai-wb-toolbar-success {
  display: block;
  max-width: 430px;
  color: var(--dsw-alias-state-success-primary);
}
.yiai-wb-canvas-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 24px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  pointer-events: none;
}
.yiai-wb-canvas-empty strong {
  color: var(--dsw-alias-label-secondary);
  font-size: 14px;
  font-weight: 500;
}
.yiai-wb-zoombar {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 4px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-overlay);
}
.yiai-wb-zoomvalue {
  min-width: 42px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  text-align: center;
}
.yiai-wb-iconbtn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 1;
}
@media (hover: hover) {
  .yiai-wb-iconbtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.yiai-wb .yiai-wb-zoombar .yiai-wb-button {
  min-height: 24px;
  padding: 1px 6px;
  font-size: 11px;
}
.yiai-wb-composerBody {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 0 12px 16px;
}
.yiai-wb-mode {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-mode strong {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.yiai-wb-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.yiai-wb-fieldhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.yiai-wb-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
}
.yiai-wb-field select,
.yiai-wb-field input[type="text"],
.yiai-wb-field input[type="number"],
.yiai-wb-field textarea {
  width: 100%;
  min-height: 32px;
  padding: 5px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-field textarea {
  min-height: 102px;
  resize: vertical;
  line-height: 1.55;
}
.yiai-wb-field input::placeholder,
.yiai-wb-field textarea::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.yiai-wb-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
}
.yiai-wb-details {
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-details summary {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  user-select: none;
}
.yiai-wb-details[open] summary {
  margin-bottom: 8px;
}
.yiai-wb-detailsBody {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.yiai-wb-refs {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
}
.yiai-wb-ref {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 2px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.yiai-wb-ref-index {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1;
}
.yiai-wb-ref-thumb {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 4px;
  background: var(--dsw-alias-bg-base);
  object-fit: cover;
}
.yiai-wb-ref-thumb.is-broken {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
.yiai-wb-ref-actions {
  display: flex;
  flex: none;
  gap: 1px;
  margin-left: auto;
}
.yiai-wb-details .yiai-wb-field,
.yiai-wb-composerBody > .yiai-wb-field {
  min-width: 0;
}
.yiai-wb-submit {
  width: 100%;
  min-height: 34px;
  font-size: 13px;
}
.yiai-wb-maskPane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
}
.yiai-wb-maskHead {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-maskHeading {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-maskDims {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.yiai-wb-maskTools {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.yiai-wb .yiai-wb-maskTool {
  min-height: 26px;
  padding: 2px 8px;
  font-size: 11px;
}
.yiai-wb .yiai-wb-maskTool.is-active {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.yiai-wb-maskBrush {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
  white-space: nowrap;
}
.yiai-wb-maskBrush input {
  width: 104px;
  accent-color: var(--dsw-alias-brand-primary);
}
.yiai-wb-maskToolsSpacer {
  flex: 1;
}
.yiai-wb-maskViewport {
  display: flex;
  flex: 1;
  align-items: flex-start;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  padding: 16px;
  overflow: auto;
  background: var(--dsw-alias-bg-layer-1);
}
.yiai-wb-maskStage {
  position: relative;
  flex: none;
  max-width: 100%;
  line-height: 0;
}
.yiai-wb-maskImage {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: calc(100vh - 245px);
  user-select: none;
  -webkit-user-drag: none;
}
.yiai-wb-maskCanvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  opacity: 0.58;
}
.yiai-wb-maskFoot {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.yiai-wb-maskReady {
  color: var(--dsw-alias-state-success-primary);
}
.yiai-wb-maskActions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 7px;
}
.yiai-wb-job {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-2);
}
.yiai-wb-jobHead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.yiai-wb-jobTitle {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 19px;
}
.yiai-wb-jobId {
  margin-top: 1px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
  word-break: break-all;
}
.yiai-wb-progress {
  height: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-border-l1);
}
.yiai-wb-progress > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--dsw-alias-brand-primary);
  transition: width 0.2s ease;
}
.yiai-wb-jobProgressText {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.yiai-wb-jobList {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.yiai-wb-jobItem {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.yiai-wb-jobItemNumber {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
}
.yiai-wb-state-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-label-tertiary);
}
.yiai-wb-state-dot.is-saved {
  background: var(--dsw-alias-state-success-primary);
}
.yiai-wb-state-dot.is-working {
  background: var(--dsw-alias-brand-primary);
}
.yiai-wb-state-dot.is-warning {
  background: var(--dsw-alias-state-warn-primary);
}
.yiai-wb-state-dot.is-error {
  background: var(--dsw-alias-state-error-primary);
}
@media (max-width: 1100px) {
  .yiai-wb-body {
    grid-template-columns: minmax(176px, min(var(--yiai-wb-library-width), 34%)) minmax(0, 1fr) minmax(252px, 288px);
  }
}
@media (max-width: 860px) {
  .yiai-wb {
    overflow: auto;
  }
  .yiai-wb-body {
    display: flex;
    flex-direction: column;
    overflow: visible;
  }
  .yiai-wb-subtitle {
    display: none;
  }
  .yiai-wb-library {
    flex: none;
    max-height: 560px;
    border-right: 0;
    border-bottom: 1px solid var(--dsw-alias-border-l1);
  }
  .yiai-wb-library-resizer {
    display: none;
  }
  .yiai-wb-upload {
    padding-top: 8px;
    padding-bottom: 10px;
  }
  .yiai-wb-canvas {
    flex: none;
    min-height: 430px;
  }
  .yiai-wb-composer {
    flex: none;
    overflow: visible;
    border-top: 1px solid var(--dsw-alias-border-l1);
    border-left: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .yiai-wb-spinner {
    animation: none;
  }
  .yiai-wb-progress > span {
    transition: none;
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
      supportsMask: false,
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

    const WORKBENCH_STORAGE_PREFIX = 'yiai-tools.workbench.v1:'
    const WORKBENCH_LIBRARY_WIDTH_KEY = 'yiai-tools.workbench.libraryWidth.v1'
    const WORKBENCH_LIBRARY_DEFAULT_WIDTH = 320
    const WORKBENCH_LIBRARY_MIN_WIDTH = 176
    const WORKBENCH_LIBRARY_MAX_WIDTH = 520
    const WORKBENCH_NODE_WIDTH = 230
    const WORKBENCH_MIN_SCALE = 0.25
    const WORKBENCH_MAX_SCALE = 2.5
    const WORKBENCH_MASK_MAX_DIMENSION = 4096
    const WORKBENCH_ACTIVE_STATES = new Set(['queued', 'sending', 'responded'])
    // Only these explicit server responses prove that the guarded submission
    // did not create a task. Network errors, 5xx and bare HTTP status codes
    // must keep the submission intent so a retry cannot become a second charge.
    const WORKBENCH_UNCREATED_CODES = new Set([
      'invalid_json',
      'invalid_request',
      'invalid_prompt',
      'invalid_count',
      'invalid_reference',
      'invalid_submission',
      'payload_too_large',
      'reference_not_found',
      'reference_image_type',
      'unsupported_media_type',
      'generation_not_started',
      'submission_conflict',
      'invalid_mask',
      'invalid_mask_image',
      'invalid_mask_empty',
      'invalid_mask_source',
      'mask_too_large',
      'mask_not_found',
      'mask_dimensions_mismatch',
      'mask_unreadable',
    ])
    const WORKBENCH_KNOWN_STATES = new Set([
      'queued',
      'sending',
      'responded',
      'saved',
      'not-sent',
      'rejected',
      'unknown',
      'billed-not-saved',
      'empty-result',
    ])
    const WORKBENCH_DEFAULT_LIMITS = {
      maxCount: 4,
      maxReferenceBytes: 20 * 1024 * 1024,
      maxLibraryItems: 240,
    }
    const WORKBENCH_DOWNLOAD_EXTENSIONS = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/avif': 'avif',
    }

    function asPlainObject(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }

    function finiteNumber(value, fallback) {
      return typeof value === 'number' && Number.isFinite(value) ? value : fallback
    }

    function validWorkbenchAssetId(value) {
      return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
    }

    function sanitizeWorkbenchSubmission(raw) {
      if (!asPlainObject(raw)
        || typeof raw.prompt !== 'string'
        || !raw.prompt.trim()
        || raw.prompt.length > 16000
        || !Number.isInteger(raw.count)
        || raw.count < 1
        || raw.count > WORKBENCH_DEFAULT_LIMITS.maxCount
        || !Array.isArray(raw.references)
        || raw.references.length > 32
        || raw.references.some((id) => !validWorkbenchAssetId(id))) return null
      const references = [...new Set(raw.references)]
      if (references.length !== raw.references.length) return null
      const payload = { prompt: raw.prompt, count: raw.count, references }
      if (raw.mask !== undefined) {
        if (references.length === 0 || !asPlainObject(raw.mask)
          || Object.keys(raw.mask).length !== 2
          || raw.mask.referenceId !== references[0]
          || !validWorkbenchAssetId(raw.mask.assetId)) return null
        payload.mask = { referenceId: references[0], assetId: raw.mask.assetId }
      }
      if (raw.markup !== undefined) {
        if (references.length === 0 || !asPlainObject(raw.markup)
          || Object.keys(raw.markup).length !== 2
          || raw.markup.referenceId !== references[0]
          || !validWorkbenchAssetId(raw.markup.assetId)) return null
        payload.markup = { referenceId: references[0], assetId: raw.markup.assetId }
      }
      for (const field of ['model', 'aspect', 'resolution', 'size', 'quality', 'background', 'outputFormat']) {
        const value = raw[field]
        if (value === undefined) continue
        if (typeof value !== 'string' || !value || value.length > 200 || value.trim() !== value
          || /[\u0000-\u001f\u007f]/.test(value)) return null
        payload[field] = value
      }
      return payload
    }

    function newWorkbenchSubmissionId() {
      const bytes = new Uint8Array(16)
      globalThis.crypto.getRandomValues(bytes)
      return `yiai-wb-${Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')}`
    }

    function clampWorkbenchScale(value) {
      return Math.min(WORKBENCH_MAX_SCALE, Math.max(WORKBENCH_MIN_SCALE, value))
    }

    function clampWorkbenchLibraryWidth(value) {
      return Math.min(WORKBENCH_LIBRARY_MAX_WIDTH, Math.max(WORKBENCH_LIBRARY_MIN_WIDTH, Math.round(value)))
    }

    function loadWorkbenchLibraryWidth() {
      try {
        const raw = window.localStorage.getItem(WORKBENCH_LIBRARY_WIDTH_KEY)
        if (!raw) return WORKBENCH_LIBRARY_DEFAULT_WIDTH
        const value = Number(raw)
        return Number.isFinite(value) ? clampWorkbenchLibraryWidth(value) : WORKBENCH_LIBRARY_DEFAULT_WIDTH
      } catch {
        return WORKBENCH_LIBRARY_DEFAULT_WIDTH
      }
    }

    function saveWorkbenchLibraryWidth(value) {
      try {
        window.localStorage.setItem(WORKBENCH_LIBRARY_WIDTH_KEY, String(clampWorkbenchLibraryWidth(value)))
      } catch {
        // The width preference is optional; dragging still works without storage.
      }
    }

    function workbenchDownloadName(assetId, mime) {
      const extension = WORKBENCH_DOWNLOAD_EXTENSIONS[mime] || 'img'
      return `yiai-image-${assetId.slice(0, 12)}.${extension}`
    }

    function workbenchDownloadUrl(sessionId, assetId) {
      return workbenchRequestUrl('asset', sessionId, { id: assetId, download: '1' })
    }

    function drawWorkbenchMaskDot(context, stroke) {
      if (!stroke.points.length) return
      context.save()
      context.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
      context.fillStyle = stroke.markup ? 'red' : 'white'
      context.beginPath()
      context.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2)
      context.fill()
      context.restore()
    }

    function drawWorkbenchMaskSegment(context, stroke, from, to) {
      context.save()
      context.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
      context.strokeStyle = stroke.markup ? 'red' : 'white'
      context.lineWidth = stroke.size
      context.lineCap = 'round'
      context.lineJoin = 'round'
      context.beginPath()
      context.moveTo(from.x, from.y)
      context.lineTo(to.x, to.y)
      context.stroke()
      context.restore()
    }

    function paintWorkbenchMaskHistory(canvas, draft) {
      const context = canvas.getContext('2d')
      if (!context) return
      context.save()
      context.globalCompositeOperation = 'source-over'
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.restore()
      for (const stroke of draft.strokes) {
        drawWorkbenchMaskDot(context, stroke)
        for (let index = 1; index < stroke.points.length; index += 1) {
          drawWorkbenchMaskSegment(context, stroke, stroke.points[index - 1], stroke.points[index])
        }
      }
    }

    function workbenchMaskHasPaint(canvas) {
      const context = canvas.getContext('2d')
      if (!context) return false
      // Scan in bands so a large reference never needs a second full-size RGBA copy.
      const bandHeight = 128
      for (let y = 0; y < canvas.height; y += bandHeight) {
        const height = Math.min(bandHeight, canvas.height - y)
        const pixels = context.getImageData(0, y, canvas.width, height).data
        for (let index = 3; index < pixels.length; index += 4) {
          if (pixels[index] !== 0) return true
        }
      }
      return false
    }

    function loadWorkbenchImageDimensions(url) {
      return new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => {
          if (!image.naturalWidth || !image.naturalHeight) {
            reject(new Error('Invalid image dimensions'))
            return
          }
          resolve({ width: image.naturalWidth, height: image.naturalHeight })
        }
        image.onerror = () => reject(new Error('Image load failed'))
        image.src = url
      })
    }

    function workbenchRequestUrl(action, sessionId, query = {}) {
      const params = new URLSearchParams()
      params.set('action', action)
      params.set('sessionId', sessionId)
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) params.set(key, String(value))
      }
      return `${WORKBENCH_ROUTE}?${params.toString()}`
    }

    async function workbenchRequest(action, sessionId, options = {}) {
      const init = {
        method: options.method || 'GET',
        cache: 'no-store',
        signal: options.signal,
      }
      if (options.json !== undefined) {
        init.headers = { 'Content-Type': 'application/json' }
        init.body = JSON.stringify(options.json)
      } else if (options.body !== undefined) {
        init.headers = options.headers || {}
        init.body = options.body
      }
      let response
      try {
        response = await fetch(workbenchRequestUrl(action, sessionId, options.query), init)
      } catch (error) {
        if (error?.name === 'AbortError') throw error
        const networkError = new Error(error?.message || String(error))
        networkError.network = true
        throw networkError
      }
      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }
      if (!response.ok) {
        const error = new Error((data && typeof data.error === 'string' && data.error) || `HTTP ${response.status}`)
        error.status = response.status
        error.code = data?.code
        throw error
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        const error = new Error('Invalid workbench response')
        error.invalidResponse = true
        throw error
      }
      return data
    }

    function workbenchErrorText(error, tr) {
      if (error?.invalidResponse) return tr('workbench.invalidResponse')
      if (error?.status === 401) return tr('imageConfig.sessionUnauthorized')
      if (error?.status) return error.message || tr('workbench.requestFailed', { status: error.status })
      if (error?.network) return tr('workbench.networkFailed', { message: error.message })
      return error?.message || tr('workbench.requestFailed', { status: '?' })
    }

    function defaultWorkbenchState() {
      return {
        version: 1,
        nodes: [],
        viewport: { x: 48, y: 48, scale: 1 },
        references: [],
        pendingJob: null,
      }
    }

    function sanitizeWorkbenchLineage(raw) {
      if (!asPlainObject(raw)) return null
      if (typeof raw.jobId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(raw.jobId)) return null
      return {
        jobId: raw.jobId,
        references: uniqueStrings(asArray(raw.references).filter(validWorkbenchAssetId)),
        prompt: typeof raw.prompt === 'string' ? raw.prompt.slice(0, 16000) : '',
      }
    }

    function sanitizeWorkbenchState(raw) {
      const empty = defaultWorkbenchState()
      if (!asPlainObject(raw) || raw.version !== 1) return empty
      const nodes = []
      const seen = new Set()
      for (const value of asArray(raw.nodes).slice(0, 500)) {
        if (!asPlainObject(value) || !validWorkbenchAssetId(value.assetId) || seen.has(value.assetId)) continue
        seen.add(value.assetId)
        nodes.push({
          assetId: value.assetId,
          x: finiteNumber(value.x, 0),
          y: finiteNumber(value.y, 0),
          mime: typeof value.mime === 'string' ? value.mime.slice(0, 80) : '',
          bytes: Math.max(0, finiteNumber(value.bytes, 0)),
          createdAt: typeof value.createdAt === 'string' ? value.createdAt.slice(0, 80) : '',
          source: value.source === 'upload' ? 'upload' : 'generated',
          canReference: Boolean(value.canReference),
          lineage: sanitizeWorkbenchLineage(value.lineage),
        })
      }
      const knownIds = new Set(nodes.map((node) => node.assetId))
      const references = uniqueStrings(asArray(raw.references).filter((id) => validWorkbenchAssetId(id) && knownIds.has(id)))
      let pendingJob = null
      const pending = raw.pendingJob
      if (asPlainObject(pending)
        && typeof pending.jobId === 'string'
        && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(pending.jobId)) {
        pendingJob = {
          jobId: pending.jobId,
          references: uniqueStrings(asArray(pending.references).filter(validWorkbenchAssetId)),
          prompt: typeof pending.prompt === 'string' ? pending.prompt.slice(0, 16000) : '',
          createdAt: typeof pending.createdAt === 'string' ? pending.createdAt.slice(0, 80) : '',
          sessionId: typeof pending.sessionId === 'string' ? pending.sessionId.slice(0, 512) : '',
          payload: sanitizeWorkbenchSubmission(pending.payload),
        }
      }
      const rawViewport = asPlainObject(raw.viewport) ? raw.viewport : {}
      return {
        version: 1,
        nodes,
        viewport: {
          x: finiteNumber(rawViewport.x, empty.viewport.x),
          y: finiteNumber(rawViewport.y, empty.viewport.y),
          scale: clampWorkbenchScale(finiteNumber(rawViewport.scale, 1)),
        },
        references,
        pendingJob,
      }
    }

    function loadWorkbenchState(sessionId) {
      try {
        const text = window.localStorage.getItem(WORKBENCH_STORAGE_PREFIX + sessionId)
        if (!text) return defaultWorkbenchState()
        const state = sanitizeWorkbenchState(JSON.parse(text))
        if (state.pendingJob) state.pendingJob.sessionId = sessionId
        return state
      } catch {
        return defaultWorkbenchState()
      }
    }

    function saveWorkbenchState(sessionId, state) {
      try {
        window.localStorage.setItem(WORKBENCH_STORAGE_PREFIX + sessionId, JSON.stringify(state))
        return true
      } catch {
        // Local storage may be unavailable or full; generated files still live on disk.
        return false
      }
    }

    function workbenchNodeFromAsset(asset, x, y, lineage) {
      return {
        assetId: asset.id,
        x,
        y,
        mime: typeof asset.mime === 'string' ? asset.mime : '',
        bytes: finiteNumber(asset.bytes, 0),
        createdAt: typeof asset.createdAt === 'string' ? asset.createdAt : '',
        source: asset.source === 'upload' ? 'upload' : 'generated',
        canReference: Boolean(asset.canReference),
        lineage: sanitizeWorkbenchLineage(lineage),
      }
    }

    function workbenchPlacement(state, rect) {
      const scale = state.viewport.scale || 1
      const width = rect && rect.width > 0 ? rect.width : 760
      const height = rect && rect.height > 0 ? rect.height : 500
      const centerX = (width / 2 - state.viewport.x) / scale - WORKBENCH_NODE_WIDTH / 2
      const centerY = (height / 2 - state.viewport.y) / scale - 90
      const step = ((state.nodes.length % 7) - 3) * 16
      return { x: centerX + step, y: centerY + step }
    }

    function appendAssetToCanvas(state, asset, rect, { lineage = null, asReference = false } = {}) {
      let nodes = state.nodes
      let references = state.references
      let changed = false
      if (!nodes.some((node) => node.assetId === asset.id)) {
        const placement = workbenchPlacement(state, rect)
        nodes = [...nodes, workbenchNodeFromAsset(asset, placement.x, placement.y, lineage)]
        changed = true
      }
      if (asReference && asset.canReference && !references.includes(asset.id)) {
        references = [...references, asset.id]
        changed = true
      }
      return changed ? { ...state, nodes, references } : state
    }

    function workbenchStateLabel(item, tr) {
      const state = item?.state
      if (state === 'rejected') return tr('workbench.state.rejected', { status: item.httpStatus || '?' })
      if (WORKBENCH_KNOWN_STATES.has(state)) return tr(`workbench.state.${state}`)
      return tr('workbench.state.other', { state: typeof state === 'string' ? state : 'unknown' })
    }

    function workbenchStateClass(state) {
      if (state === 'saved') return ' is-saved'
      if (WORKBENCH_ACTIVE_STATES.has(state)) return ' is-working'
      if (state === 'rejected' || state === 'billed-not-saved' || state === 'empty-result') return ' is-error'
      if (state === 'unknown' || state === 'not-sent') return ' is-warning'
      return ''
    }

    function workbenchJobErrorText(error, tr) {
      if (error?.status === 404) return tr('workbench.jobMissing')
      return workbenchErrorText(error, tr)
    }

    function WorkbenchView({ sessionId, t }) {
      const tr = typeof t === 'function' ? t : (key) => key
      const [canvas, setCanvas] = useState(() => loadWorkbenchState(sessionId))
      const [library, setLibrary] = useState([])
      const [libraryTotal, setLibraryTotal] = useState(0)
      const [libraryTruncated, setLibraryTruncated] = useState(false)
      const [libraryWidth, setLibraryWidth] = useState(loadWorkbenchLibraryWidth)
      const [resizingLibrary, setResizingLibrary] = useState(false)
      const [limits, setLimits] = useState(WORKBENCH_DEFAULT_LIMITS)
      const [libraryLoading, setLibraryLoading] = useState(true)
      const [libraryError, setLibraryError] = useState(null)
      const [refreshing, setRefreshing] = useState(false)
      const [config, setConfig] = useState(null)
      const [configLoading, setConfigLoading] = useState(true)
      const [configError, setConfigError] = useState(null)
      const [form, setForm] = useState({
        model: '',
        aspect: '',
        resolution: '',
        size: '',
        quality: '',
        background: '',
        outputFormat: '',
        count: '1',
      })
      const [prompt, setPrompt] = useState('')
      const [selected, setSelected] = useState([])
      const [broken, setBroken] = useState(() => new Set())
      const [actionError, setActionError] = useState(null)
      const [uploadError, setUploadError] = useState(null)
      const [uploading, setUploading] = useState(false)
      const [downloadNotice, setDownloadNotice] = useState(null)
      const [submitError, setSubmitError] = useState(null)
      const [submitting, setSubmitting] = useState(false)
      const [job, setJob] = useState(null)
      const [jobError, setJobError] = useState(null)
      const [pollNonce, setPollNonce] = useState(0)
      const [panning, setPanning] = useState(false)
      const [maskDraft, setMaskDraft] = useState(null)
      const [markupMode, setMarkupMode] = useState(false)
      const [maskOpen, setMaskOpen] = useState(false)
      const [maskLoading, setMaskLoading] = useState(false)
      const [maskError, setMaskError] = useState(null)
      const [maskHasPaint, setMaskHasPaint] = useState(false)
      const [maskSubmitting, setMaskSubmitting] = useState(false)
      const canvasRef = useRef(null)
      const dragRef = useRef(null)
      const downloadBusyRef = useRef(false)
      const libraryResizeRef = useRef(null)
      const libraryWidthRef = useRef(libraryWidth)
      const maskCanvasRef = useRef(null)
      const maskStrokeRef = useRef(null)
      const maskLoadTokenRef = useRef(null)
      const maskUploadRef = useRef(false)
      const fileInputRef = useRef(null)
      const libraryAbortRef = useRef(null)
      const configAbortRef = useRef(null)
      const submitTokenRef = useRef(null)
      const sessionRef = useRef(sessionId)
      const canvasStateRef = useRef(canvas)
      sessionRef.current = sessionId
      canvasStateRef.current = canvas
      libraryWidthRef.current = libraryWidth

      const pending = canvas.pendingJob && canvas.pendingJob.sessionId === sessionId ? canvas.pendingJob : null
      const pendingJobId = pending ? pending.jobId : null
      const modelOptions = config ? modelOptionsFor(config) : []
      const selectedModel = form.model || config?.defaultModel || ''
      const profile = config ? profileFor(config, profileIdForModel(config, selectedModel)) : FALLBACK_PROFILE
      const refCount = canvas.references.length
      const maskSupported = Boolean(profile.supportsMask)
        && !/^gpt-image-2\.6(?:-|$)/i.test(selectedModel)
        && !/^gpt-image-2\.6(?:-|$)/i.test(selectedModel)
      const markupSupported = /^gpt-image-2\.6(?:-|$)/i.test(selectedModel)
      const annotationSupported = maskSupported || markupSupported
      const maskMatchesFirst = Boolean(maskDraft && canvas.references[0] === maskDraft.referenceId)
      // Any stroke or redo history, even one that currently leaves no pixels,
      // expresses a local-edit intent. Never silently turn that draft into a
      // full-image edit. Only an explicit clear resets both histories.
      const maskActive = Boolean(maskMatchesFirst && maskDraft
        && (maskDraft.strokes.length > 0 || maskDraft.redo.length > 0))
      const maskMaxBrush = maskDraft ? Math.max(1, Math.floor(Math.min(maskDraft.width, maskDraft.height) / 3)) : 32
      const maxCount = Number.isInteger(limits.maxCount) && limits.maxCount > 0 ? limits.maxCount : WORKBENCH_DEFAULT_LIMITS.maxCount
      const maxReferenceBytes = Number.isFinite(limits.maxReferenceBytes) && limits.maxReferenceBytes > 0
        ? limits.maxReferenceBytes
        : WORKBENCH_DEFAULT_LIMITS.maxReferenceBytes
      const countValue = Number(form.count)
      const countValid = Number.isInteger(countValue) && countValue >= 1 && countValue <= maxCount
      const sizeConflict = Boolean(form.size.trim()) && Boolean(form.aspect || form.resolution)
      const configReady = Boolean(config && config.hasBase && config.hasApiKey)
      const nodeById = new Map(canvas.nodes.map((node) => [node.assetId, node]))

      function markBroken(assetId) {
        setBroken((current) => {
          if (current.has(assetId)) return current
          const next = new Set(current)
          next.add(assetId)
          return next
        })
      }

      async function refreshLibrary() {
        libraryAbortRef.current?.abort()
        const controller = new AbortController()
        libraryAbortRef.current = controller
        setRefreshing(true)
        if (library.length === 0) setLibraryLoading(true)
        try {
          const data = await workbenchRequest('library', sessionId, { signal: controller.signal })
          if (controller.signal.aborted) return
          setLibrary(asArray(data.items).filter((item) => item && validWorkbenchAssetId(item.id)))
          setLibraryTotal(Number.isInteger(data.total) ? data.total : 0)
          setLibraryTruncated(Boolean(data.truncated))
          if (asPlainObject(data.limits)) {
            setLimits({
              maxCount: Number.isInteger(data.limits.maxCount) ? data.limits.maxCount : WORKBENCH_DEFAULT_LIMITS.maxCount,
              maxReferenceBytes: Number.isFinite(data.limits.maxReferenceBytes)
                ? data.limits.maxReferenceBytes
                : WORKBENCH_DEFAULT_LIMITS.maxReferenceBytes,
              maxLibraryItems: Number.isInteger(data.limits.maxLibraryItems)
                ? data.limits.maxLibraryItems
                : WORKBENCH_DEFAULT_LIMITS.maxLibraryItems,
            })
          }
          setLibraryError(null)
          setBroken(new Set())
        } catch (error) {
          if (error?.name === 'AbortError') return
          setLibraryError(tr('workbench.libraryLoadFailed', { message: workbenchErrorText(error, tr) }))
        } finally {
          if (!controller.signal.aborted) {
            setRefreshing(false)
            setLibraryLoading(false)
          }
        }
      }

      function startLibraryResize(event) {
        if (event.button !== 0 || libraryResizeRef.current) return
        event.preventDefault()
        event.stopPropagation()
        const capture = event.currentTarget
        libraryResizeRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: libraryWidth,
          capture,
        }
        try {
          capture.setPointerCapture?.(event.pointerId)
        } catch {
          // Pointer capture is optional; dragging still works inside the handle.
        }
        setResizingLibrary(true)
      }

      function moveLibraryResize(event) {
        const resize = libraryResizeRef.current
        if (!resize || resize.pointerId !== event.pointerId) return
        event.preventDefault()
        setLibraryWidth(clampWorkbenchLibraryWidth(resize.startWidth + event.clientX - resize.startX))
      }

      function endLibraryResize(event) {
        const resize = libraryResizeRef.current
        if (!resize || resize.pointerId !== event.pointerId) return
        libraryResizeRef.current = null
        try {
          if (resize.capture?.hasPointerCapture?.(event.pointerId)) {
            resize.capture.releasePointerCapture(event.pointerId)
          }
        } catch {
          // Ignore a capture that was already released.
        }
        setResizingLibrary(false)
        saveWorkbenchLibraryWidth(libraryWidthRef.current)
      }

      function handleLibraryResizeKeyDown(event) {
        let next
        const step = event.shiftKey ? 32 : 16
        if (event.key === 'ArrowLeft') next = libraryWidth - step
        else if (event.key === 'ArrowRight') next = libraryWidth + step
        else if (event.key === 'Home') next = WORKBENCH_LIBRARY_MIN_WIDTH
        else if (event.key === 'End') next = WORKBENCH_LIBRARY_MAX_WIDTH
        else return
        event.preventDefault()
        event.stopPropagation()
        const value = clampWorkbenchLibraryWidth(next)
        setLibraryWidth(value)
        saveWorkbenchLibraryWidth(value)
      }

      async function loadConfigData() {
        configAbortRef.current?.abort()
        const controller = new AbortController()
        configAbortRef.current = controller
        setConfigLoading(true)
        try {
          const response = await fetch(CONFIG_ROUTE, { cache: 'no-store', signal: controller.signal })
          let data = null
          try {
            data = await response.json()
          } catch {
            data = null
          }
          if (!response.ok || !asPlainObject(data)) {
            const error = new Error((data && typeof data.error === 'string' && data.error) || `HTTP ${response.status}`)
            error.status = response.status
            throw error
          }
          if (controller.signal.aborted) return
          setConfig(data)
          setConfigError(null)
          setForm((current) => {
            if (current.model) return current
            const firstModel = data.defaultModel || asArray(data.models)[0]?.id || ''
            return { ...current, model: firstModel }
          })
        } catch (error) {
          if (error?.name === 'AbortError') return
          setConfigError(tr('workbench.configLoadFailed', { message: workbenchErrorText(error, tr) }))
        } finally {
          if (!controller.signal.aborted) setConfigLoading(false)
        }
      }

      function refreshAll() {
        setActionError(null)
        void refreshLibrary()
        void loadConfigData()
      }

      function handleModelChange(event) {
        const model = event.target.value
        setForm((current) => ({
          ...current,
          model,
          aspect: '',
          resolution: '',
          size: '',
          quality: '',
          background: '',
          outputFormat: '',
        }))
      }

      function discardMaskDraft() {
        maskLoadTokenRef.current = null
        maskStrokeRef.current = null
        setMaskDraft(null)
        setMaskOpen(false)
        setMaskLoading(false)
        setMaskHasPaint(false)
        setMaskError(null)
        setMarkupMode(false)
      }

      async function openMaskEditor() {
        if (!annotationSupported) {
          setMaskError(tr('workbench.maskModelUnsupported'))
          return
        }
        if (pending) return
        const referenceId = canvas.references[0]
        if (!referenceId) {
          setMaskError(tr('workbench.maskNeedReference'))
          return
        }
        if (maskDraft && maskDraft.referenceId === referenceId) {
          setMaskError(null)
          setMaskOpen(true)
          return
        }
        const token = {}
        maskLoadTokenRef.current = token
        setMaskLoading(true)
        setMaskError(null)
        try {
          const dimensions = await loadWorkbenchImageDimensions(
            workbenchRequestUrl('asset', sessionId, { id: referenceId }),
          )
          if (maskLoadTokenRef.current !== token || sessionRef.current !== sessionId) return
          if (dimensions.width > WORKBENCH_MASK_MAX_DIMENSION || dimensions.height > WORKBENCH_MASK_MAX_DIMENSION) {
            setMaskError(tr('workbench.maskTooLarge', {
              width: dimensions.width,
              height: dimensions.height,
              max: WORKBENCH_MASK_MAX_DIMENSION,
            }))
            return
          }
          const maxBrush = Math.max(1, Math.floor(Math.min(dimensions.width, dimensions.height) / 3))
          const initialBrush = Math.min(maxBrush, Math.max(4, Math.round(Math.min(dimensions.width, dimensions.height) * 0.035)))
          setMaskDraft({
            referenceId,
            width: dimensions.width,
            height: dimensions.height,
            strokes: [],
            redo: [],
            brush: initialBrush,
            tool: 'paint',
          })
          setMarkupMode(markupSupported)
          setMaskHasPaint(false)
          setMaskOpen(true)
        } catch {
          if (maskLoadTokenRef.current !== token || sessionRef.current !== sessionId) return
          setMaskError(tr('workbench.maskLoadFailed', { message: tr('workbench.maskReadFailed') }))
        } finally {
          if (maskLoadTokenRef.current === token) setMaskLoading(false)
        }
      }

      function maskPointFromEvent(event) {
        const element = maskCanvasRef.current
        if (!element || !maskDraft) return null
        const rect = element.getBoundingClientRect()
        if (!rect.width || !rect.height) return null
        const x = Math.min(maskDraft.width - 1, Math.max(0, (event.clientX - rect.left) * maskDraft.width / rect.width))
        const y = Math.min(maskDraft.height - 1, Math.max(0, (event.clientY - rect.top) * maskDraft.height / rect.height))
        return { x, y }
      }

      function handleMaskPointerDown(event) {
        if (event.button !== 0 || !maskOpen || !maskDraft || !maskMatchesFirst || maskStrokeRef.current) return
        const element = maskCanvasRef.current
        const point = maskPointFromEvent(event)
        const context = element?.getContext('2d')
        if (!point || !context) return
        event.preventDefault()
        const stroke = {
          erase: maskDraft.tool === 'erase',
          markup: markupMode,
          size: maskDraft.brush,
          points: [point],
        }
        maskStrokeRef.current = { pointerId: event.pointerId, stroke }
        try {
          element.setPointerCapture?.(event.pointerId)
        } catch {
          // Pointer capture is optional; pointer events still work over the canvas.
        }
        drawWorkbenchMaskDot(context, stroke)
      }

      function handleMaskPointerMove(event) {
        const live = maskStrokeRef.current
        if (!live || live.pointerId !== event.pointerId) return
        const point = maskPointFromEvent(event)
        const context = maskCanvasRef.current?.getContext('2d')
        if (!point || !context) return
        event.preventDefault()
        const previous = live.stroke.points[live.stroke.points.length - 1]
        if (previous.x === point.x && previous.y === point.y) return
        live.stroke.points.push(point)
        drawWorkbenchMaskSegment(context, live.stroke, previous, point)
      }

      function finishMaskStroke(event) {
        const live = maskStrokeRef.current
        if (!live || live.pointerId !== event.pointerId) return
        maskStrokeRef.current = null
        try {
          if (event.currentTarget?.hasPointerCapture?.(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        } catch {
          // Ignore a capture that was already released.
        }
        const element = maskCanvasRef.current
        if (!element || !maskDraft) return
        if (event.type === 'pointercancel') {
          paintWorkbenchMaskHistory(element, maskDraft)
          setMaskHasPaint(workbenchMaskHasPaint(element))
          return
        }
        const stroke = live.stroke
        setMaskDraft((current) => {
          if (!current) return current
          return { ...current, strokes: [...current.strokes, stroke], redo: [] }
        })
        setMaskHasPaint(workbenchMaskHasPaint(element))
      }

      function undoMaskStroke() {
        if (maskStrokeRef.current) return
        setMaskDraft((current) => {
          if (!current || current.strokes.length === 0) return current
          const strokes = current.strokes.slice(0, -1)
          const last = current.strokes[current.strokes.length - 1]
          return { ...current, strokes, redo: [last, ...current.redo] }
        })
      }

      function redoMaskStroke() {
        if (maskStrokeRef.current) return
        setMaskDraft((current) => {
          if (!current || current.redo.length === 0) return current
          return {
            ...current,
            strokes: [...current.strokes, current.redo[0]],
            redo: current.redo.slice(1),
          }
        })
      }

      function clearMaskMarks() {
        if (maskStrokeRef.current) return
        setMaskDraft((current) => (current ? { ...current, strokes: [], redo: [] } : current))
        setMaskHasPaint(false)
      }

      function setMaskTool(tool) {
        if (maskStrokeRef.current) return
        setMaskDraft((current) => (current ? { ...current, tool } : current))
      }

      function setMaskBrush(value) {
        if (maskStrokeRef.current) return
        const size = Math.min(maskMaxBrush, Math.max(1, Math.round(Number(value) || 1)))
        setMaskDraft((current) => (current ? { ...current, brush: size } : current))
      }

      function encodeWorkbenchMask(draft) {
        const element = document.createElement('canvas')
        element.width = draft.width
        element.height = draft.height
        paintWorkbenchMaskHistory(element, draft)
        return new Promise((resolve, reject) => {
          element.toBlob((blob) => {
            element.width = 0
            element.height = 0
            if (blob) resolve(blob)
            else reject(new Error('Could not encode the mask'))
          }, 'image/png')
        })
      }

      function handleFieldChange(field, value) {
        setForm((current) => {
          const next = { ...current, [field]: value }
          if ((field === 'aspect' || field === 'resolution') && value) {
            next.size = ''
          }
          if (field === 'size' && value.trim()) {
            next.aspect = ''
            next.resolution = ''
          }
          if (field === 'background' && value === 'transparent') {
            const allowed = asArray(profile.transparentOutputFormats)
            if (next.outputFormat && allowed.length > 0 && !allowed.includes(next.outputFormat)) {
              next.outputFormat = allowed.includes('png') ? 'png' : ''
            }
          }
          return next
        })
      }

      function handleSelectedPointerDown(event, assetId) {
        if (event.button !== 0) return
        event.stopPropagation()
        const additive = event.shiftKey || event.ctrlKey || event.metaKey
        setSelected((current) => {
          if (!additive) return [assetId]
          return current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId]
        })
        const node = nodeById.get(assetId)
        if (!node) return
        dragRef.current = {
          kind: 'node',
          assetId,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          originX: node.x,
          originY: node.y,
          scale: canvas.viewport.scale,
          capture: event.currentTarget,
          moved: false,
        }
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId)
        } catch {
          // Pointer capture is optional; pointer events still bubble while inside the canvas.
        }
      }

      function handleNodeKeyDown(event, assetId) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        const additive = event.shiftKey || event.ctrlKey || event.metaKey
        setSelected((current) => {
          if (!additive) return [assetId]
          return current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId]
        })
      }

      function handleCanvasPointerDown(event) {
        if (event.button !== 0) return
        event.preventDefault()
        setSelected([])
        setPanning(true)
        dragRef.current = {
          kind: 'pan',
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          originX: canvas.viewport.x,
          originY: canvas.viewport.y,
          capture: event.currentTarget,
          moved: false,
        }
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId)
        } catch {
          // Pointer capture is optional.
        }
      }

      function handlePointerMove(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        const dx = event.clientX - drag.startX
        const dy = event.clientY - drag.startY
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) <= 2) return
        drag.moved = true
        if (drag.kind === 'node') {
          setCanvas((current) => ({
            ...current,
            nodes: current.nodes.map((node) => (
              node.assetId === drag.assetId
                ? { ...node, x: drag.originX + dx / drag.scale, y: drag.originY + dy / drag.scale }
                : node
            )),
          }))
          return
        }
        setCanvas((current) => ({
          ...current,
          viewport: { ...current.viewport, x: drag.originX + dx, y: drag.originY + dy },
        }))
      }

      function endPointerDrag(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        try {
          if (drag.capture?.hasPointerCapture?.(event.pointerId)) {
            drag.capture.releasePointerCapture(event.pointerId)
          }
        } catch {
          // Ignore a capture that was already released by the browser.
        }
        if (drag.kind === 'pan') setPanning(false)
      }

      function stopCanvasPointer(event) {
        event.stopPropagation()
      }

      function zoomWorkbenchAtCenter(factor) {
        const rect = canvasRef.current?.getBoundingClientRect()
        const centerX = rect ? rect.width / 2 : 400
        const centerY = rect ? rect.height / 2 : 300
        setCanvas((current) => {
          const scale = current.viewport.scale
          const nextScale = clampWorkbenchScale(scale * factor)
          if (nextScale === scale) return current
          const worldX = (centerX - current.viewport.x) / scale
          const worldY = (centerY - current.viewport.y) / scale
          return {
            ...current,
            viewport: {
              scale: nextScale,
              x: centerX - worldX * nextScale,
              y: centerY - worldY * nextScale,
            },
          }
        })
      }

      function resetWorkbenchView() {
        setCanvas((current) => ({ ...current, viewport: { x: 48, y: 48, scale: 1 } }))
      }

      function fitWorkbenchView() {
        const element = canvasRef.current
        if (!element) return
        const rect = element.getBoundingClientRect()
        const nodes = element.querySelectorAll('[data-yiai-node="true"]')
        if (!rect.width || !rect.height || nodes.length === 0) {
          resetWorkbenchView()
          return
        }
        let minX = Infinity
        let minY = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        for (const node of nodes) {
          const x = node.offsetLeft
          const y = node.offsetTop
          const width = node.offsetWidth || WORKBENCH_NODE_WIDTH
          const height = node.offsetHeight || 120
          minX = Math.min(minX, x)
          minY = Math.min(minY, y)
          maxX = Math.max(maxX, x + width)
          maxY = Math.max(maxY, y + height)
        }
        const boxWidth = Math.max(1, maxX - minX)
        const boxHeight = Math.max(1, maxY - minY)
        const padding = 56
        const scale = clampWorkbenchScale(Math.min(
          1,
          Math.max(0.01, (rect.width - padding * 2) / boxWidth),
          Math.max(0.01, (rect.height - padding * 2) / boxHeight),
        ))
        setCanvas((current) => ({
          ...current,
          viewport: {
            scale,
            x: (rect.width - boxWidth * scale) / 2 - minX * scale,
            y: (rect.height - boxHeight * scale) / 2 - minY * scale,
          },
        }))
      }

      function removeSelectedNodes() {
        const removing = new Set(selected)
        if (removing.size === 0) return
        const remainingReferences = canvas.references.filter((id) => !removing.has(id))
        if (maskDraft && remainingReferences[0] !== maskDraft.referenceId) discardMaskDraft()
        setCanvas((current) => ({
          ...current,
          nodes: current.nodes.filter((node) => !removing.has(node.assetId)),
          references: current.references.filter((id) => !removing.has(id)),
        }))
        setSelected([])
      }

      function addSelectedAsReferences() {
        const additions = []
        let unsupported = false
        for (const assetId of selected) {
          const node = nodeById.get(assetId)
          if (!node) continue
          if (!node.canReference) {
            unsupported = true
            continue
          }
          if (!canvas.references.includes(assetId) && !additions.includes(assetId)) additions.push(assetId)
        }
        if (additions.length > 0) {
          setCanvas((current) => {
            const references = [...current.references]
            for (const assetId of additions) {
              if (!references.includes(assetId)) references.push(assetId)
            }
            return { ...current, references }
          })
        }
        setActionError(unsupported ? tr('workbench.unsupportedReference') : null)
      }

      function moveReference(index, delta) {
        const target = index + delta
        if (maskDraft && (index === 0 || target === 0)) {
          const nextFirst = index === 0 ? canvas.references[target] : canvas.references[index]
          if (nextFirst !== maskDraft.referenceId) discardMaskDraft()
        }
        setCanvas((current) => {
          if (index < 0 || target < 0 || index >= current.references.length || target >= current.references.length) return current
          const references = [...current.references]
          const moved = references[index]
          references[index] = references[target]
          references[target] = moved
          return { ...current, references }
        })
      }

      function removeReference(assetId) {
        if (maskDraft && assetId === maskDraft.referenceId) discardMaskDraft()
        setCanvas((current) => ({
          ...current,
          references: current.references.filter((id) => id !== assetId),
        }))
      }

      function addAssetToCanvas(asset) {
        const rect = canvasRef.current?.getBoundingClientRect()
        setCanvas((current) => appendAssetToCanvas(current, asset, rect))
        setActionError(null)
      }

      function addAssetAsReference(asset) {
        if (!asset.canReference) {
          setActionError(tr('workbench.unsupportedReference'))
          return
        }
        const rect = canvasRef.current?.getBoundingClientRect()
        setCanvas((current) => appendAssetToCanvas(current, asset, rect, { asReference: true }))
        setActionError(null)
      }

      async function uploadReferenceFile(file) {
        if (!file) return
        setUploadError(null)
        if (file.size > maxReferenceBytes) {
          setUploadError(tr('workbench.uploadTooLarge', { mb: Math.round(maxReferenceBytes / 1048576) }))
          return
        }
        const requestSession = sessionId
        setUploading(true)
        try {
          const data = await workbenchRequest('reference', requestSession, {
            method: 'POST',
            body: file,
            headers: { 'Content-Type': file.type || 'application/octet-stream' },
          })
          if (sessionRef.current !== requestSession) return
          const asset = data.asset
          if (!asset || !validWorkbenchAssetId(asset.id)) {
            const error = new Error('Invalid reference response')
            error.invalidResponse = true
            throw error
          }
          const rect = canvasRef.current?.getBoundingClientRect()
          setCanvas((current) => appendAssetToCanvas(current, asset, rect, { asReference: true }))
          setActionError(null)
          await refreshLibrary()
        } catch (error) {
          if (sessionRef.current !== requestSession || error?.name === 'AbortError') return
          setUploadError(tr('workbench.uploadFailed', { message: workbenchErrorText(error, tr) }))
        } finally {
          if (sessionRef.current === requestSession) setUploading(false)
        }
      }

      function handleFileChange(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (file) void uploadReferenceFile(file)
      }

      async function handleSubmit() {
        if (submitTokenRef.current || maskUploadRef.current) return
        setSubmitError(null)
        let requestSession = sessionId
        let submissionId
        let payload
        let maskedSubmission = false
        if (pending) {
          if (!pending.payload) {
            setSubmitError(tr('workbench.pendingUnavailable'))
            return
          }
          // Only the exact persisted snapshot is resent, always with its
          // original id. Editing the form cannot silently alter this attempt.
          requestSession = pending.sessionId
          submissionId = pending.jobId
          payload = { submissionId, ...pending.payload }
          setPollNonce((value) => value + 1)
        } else {
          if (!prompt.trim()) {
            setSubmitError(tr('workbench.promptRequired'))
            return
          }
          if (!countValid) {
            setSubmitError(tr('workbench.maxCountError', { max: maxCount }))
            return
          }
          if (sizeConflict) {
            setSubmitError(tr('workbench.sizeConflict'))
            return
          }
          if (!configReady) {
            setSubmitError(tr('workbench.missingCredentials'))
            return
          }
           if (maskActive && !annotationSupported) {
            setSubmitError(tr('workbench.maskModelUnsupported'))
            return
          }
          const submittedPrompt = prompt
          const submittedReferences = [...canvas.references]
          const submittedForm = { ...form }
          submissionId = newWorkbenchSubmissionId()
           let maskPayload = null
           let markupPayload = null
          if (maskActive) {
            if (!maskDraft || !maskMatchesFirst) {
              setSubmitError(tr('workbench.maskRequired'))
              return
            }
            if (!maskHasPaint) {
              setSubmitError(tr('workbench.maskEmpty'))
              return
            }
            const uploadToken = {}
            maskUploadRef.current = uploadToken
            setMaskSubmitting(true)
            try {
              const draft = maskDraft
              const blob = await encodeWorkbenchMask(draft)
               const annotationAction = markupMode ? 'markup' : 'mask'
               const data = await workbenchRequest(annotationAction, requestSession, {
                method: 'POST',
                body: blob,
                headers: { 'Content-Type': 'image/png' },
              })
              if (sessionRef.current !== requestSession) return
               const uploaded = data[markupMode ? 'markup' : 'mask']
              if (!uploaded || !validWorkbenchAssetId(uploaded.assetId)
                || uploaded.width !== draft.width || uploaded.height !== draft.height) {
                const error = new Error('Invalid mask upload response')
                error.invalidResponse = true
                throw error
              }
               if (markupMode) markupPayload = { referenceId: submittedReferences[0], assetId: uploaded.assetId }
               else maskPayload = { referenceId: submittedReferences[0], assetId: uploaded.assetId }
            } catch (error) {
              if (sessionRef.current !== requestSession) return
              setSubmitError(tr('workbench.maskUploadFailed', { message: workbenchErrorText(error, tr) }))
              return
            } finally {
              if (maskUploadRef.current === uploadToken) maskUploadRef.current = null
              if (sessionRef.current === requestSession) setMaskSubmitting(false)
            }
          }
          payload = {
            submissionId,
            prompt: submittedPrompt,
            count: countValue,
            references: submittedReferences,
          }
          if (maskPayload) payload.mask = maskPayload
          if (markupPayload) payload.markup = markupPayload
          const model = submittedForm.model.trim()
          if (model) payload.model = model
          for (const field of ['aspect', 'resolution', 'size', 'quality', 'background', 'outputFormat']) {
            const value = submittedForm[field].trim()
            if (value) payload[field] = value
          }
          const nextCanvas = {
            ...canvasStateRef.current,
            pendingJob: {
              jobId: submissionId,
              references: submittedReferences,
              prompt: submittedPrompt,
              createdAt: new Date().toISOString(),
              sessionId: requestSession,
              payload: sanitizeWorkbenchSubmission(payload),
            },
          }
          // Persist the request before the paid POST. A lost response, reload
          // or session switch must never make the same click look unsubmitted.
          if (!saveWorkbenchState(requestSession, nextCanvas)) {
            setSubmitError(tr('workbench.storageRequired'))
            return
          }
          setCanvas(nextCanvas)
          if (maskPayload || markupPayload) setMaskOpen(false)
        }
        const token = {}
        submitTokenRef.current = token
        setJob(null)
        setJobError(null)
        setSubmitting(true)
        try {
          const data = await workbenchRequest('jobs', requestSession, { method: 'POST', json: payload })
          if (sessionRef.current !== requestSession) return
          if (!data || data.jobId !== submissionId) {
            const error = new Error('Invalid submit response')
            error.invalidResponse = true
            throw error
          }
        } catch (error) {
          if (sessionRef.current !== requestSession) return
          // Only an explicit pre-creation error code proves that no task
          // exists. A bare HTTP status from a proxy or an unknown error must
          // keep the guarded intent so resubmission cannot become a new charge.
          if (WORKBENCH_UNCREATED_CODES.has(error?.code)) {
            setCanvas((current) => {
              if (current.pendingJob?.jobId !== submissionId) return current
              return { ...current, pendingJob: null }
            })
          }
          setSubmitError(tr('workbench.submitFailed', { message: workbenchErrorText(error, tr) }))
        } finally {
          if (submitTokenRef.current === token) {
            submitTokenRef.current = null
            if (sessionRef.current === requestSession) setSubmitting(false)
          }
        }
      }

      useEffect(() => {
        setCanvas(loadWorkbenchState(sessionId))
        setSelected([])
        setBroken(new Set())
        setActionError(null)
        setUploadError(null)
        setDownloadNotice(null)
        setSubmitError(null)
        setJob(null)
        setJobError(null)
        setLibrary([])
        setLibraryTotal(0)
        setLibraryTruncated(false)
        setLibraryError(null)
        setConfig(null)
        setConfigError(null)
        setConfigLoading(true)
        setRefreshing(false)
        setLibraryLoading(true)
        libraryResizeRef.current = null
        setResizingLibrary(false)
        setUploading(false)
        setSubmitting(false)
        submitTokenRef.current = null
        maskLoadTokenRef.current = null
        maskStrokeRef.current = null
        maskUploadRef.current = null
        setMaskDraft(null)
        setMaskOpen(false)
        setMaskLoading(false)
        setMaskError(null)
        setMaskHasPaint(false)
        setMaskSubmitting(false)
        setForm({
          model: '',
          aspect: '',
          resolution: '',
          size: '',
          quality: '',
          background: '',
          outputFormat: '',
          count: '1',
        })
        void refreshLibrary()
        void loadConfigData()
        return () => {
          libraryAbortRef.current?.abort()
          configAbortRef.current?.abort()
        }
      }, [sessionId])

      useEffect(() => {
        const timer = setTimeout(() => {
          saveWorkbenchState(sessionId, canvas)
        }, 160)
        return () => clearTimeout(timer)
      }, [sessionId, canvas])

      useEffect(() => {
        if (!maskOpen || !maskDraft || !maskCanvasRef.current) return
        const element = maskCanvasRef.current
        if (maskStrokeRef.current) return
        paintWorkbenchMaskHistory(element, maskDraft)
        setMaskHasPaint(workbenchMaskHasPaint(element))
      }, [maskOpen, maskDraft?.strokes])

      useEffect(() => {
        const element = canvasRef.current
        if (!element) return undefined
        function onWheel(event) {
          event.preventDefault()
          const rect = element.getBoundingClientRect()
          const localX = event.clientX - rect.left
          const localY = event.clientY - rect.top
          const factor = Math.exp(-event.deltaY * 0.0012)
          setCanvas((current) => {
            const scale = current.viewport.scale
            const nextScale = clampWorkbenchScale(scale * factor)
            if (nextScale === scale) return current
            const worldX = (localX - current.viewport.x) / scale
            const worldY = (localY - current.viewport.y) / scale
            return {
              ...current,
              viewport: {
                scale: nextScale,
                x: localX - worldX * nextScale,
                y: localY - worldY * nextScale,
              },
            }
          })
        }
        element.addEventListener('wheel', onWheel, { passive: false })
        return () => element.removeEventListener('wheel', onWheel)
      }, [])

      useEffect(() => {
        if (!pending) return undefined
        let cancelled = false
        let timer
        let controller
        const meta = pending

        const finish = (state) => {
          if (cancelled) return
          setJob(state)
          setCanvas((current) => {
            if (!current.pendingJob || current.pendingJob.jobId !== meta.jobId) return current
            const rect = canvasRef.current?.getBoundingClientRect()
            let nodes = [...current.nodes]
            for (const item of asArray(state.items)) {
              for (const asset of asArray(item.assets)) {
                if (!asset || !validWorkbenchAssetId(asset.id)) continue
                if (nodes.some((node) => node.assetId === asset.id)) continue
                const placement = workbenchPlacement({ ...current, nodes }, rect)
                nodes.push(workbenchNodeFromAsset(asset, placement.x, placement.y, {
                  jobId: meta.jobId,
                  references: meta.references,
                  prompt: meta.prompt,
                }))
              }
            }
            return { ...current, nodes, pendingJob: null }
          })
          if (asArray(state.items).some((item) => asArray(item.assets).length > 0)) {
            void refreshLibrary()
          }
        }

        async function poll() {
          if (cancelled) return
          controller = new AbortController()
          try {
            const state = await workbenchRequest('job', sessionId, {
              query: { jobId: meta.jobId },
              signal: controller.signal,
            })
            if (cancelled) return
            setJob(state)
            setJobError(null)
            if (state.active && !state.interrupted) {
              timer = setTimeout(() => { void poll() }, 1400)
              return
            }
            finish(state)
          } catch (error) {
            if (cancelled || error?.name === 'AbortError') return
            setJobError(workbenchJobErrorText(error, tr))
            if (error?.status === 401 || error?.status === 403) return
            if (error?.status === 404) {
              const startedAt = Date.parse(meta.createdAt)
              if (!Number.isFinite(startedAt) || Date.now() - startedAt > 20_000) return
            }
            timer = setTimeout(() => { void poll() }, 1800)
          }
        }

        void poll()
        return () => {
          cancelled = true
          controller?.abort()
          if (timer !== undefined) clearTimeout(timer)
        }
      }, [sessionId, pendingJobId, pollNonce])

      function selectField(key, label, values, value) {
        return h('label', { className: 'yiai-wb-field', key },
          h('span', { className: 'yiai-wb-label' }, label),
          h('select', {
            value,
            onChange: (event) => handleFieldChange(key, event.target.value),
          },
          h('option', { value: '' }, tr('workbench.defaultOption')),
          ...values.map((entry) => h('option', { key: entry, value: entry }, entry)),
          ),
        )
      }

      async function saveWorkbenchAsset(event, assetId, mime) {
        if (typeof window.showSaveFilePicker !== 'function') return
        // Desktop downloads are intercepted by the host and receive a legacy
        // "Session log saved" toast. Write through a picker instead; plain
        // browsers without this API keep the anchor's normal download.
        event.preventDefault()
        event.stopPropagation()
        if (downloadBusyRef.current) return
        downloadBusyRef.current = true
        const suggestedName = workbenchDownloadName(assetId, mime)
        try {
          let handle
          try {
            const extension = WORKBENCH_DOWNLOAD_EXTENSIONS[mime]
            handle = await window.showSaveFilePicker({
              suggestedName,
              types: extension ? [{
                description: tr('workbench.downloadImage'),
                accept: { [mime]: [`.${extension}`] },
              }] : undefined,
            })
          } catch (error) {
            if (error?.name === 'AbortError') return
            throw error
          }
          let response
          try {
            response = await fetch(workbenchDownloadUrl(sessionId, assetId), { cache: 'no-store' })
          } catch (error) {
            if (error?.name === 'AbortError') throw error
            const networkError = new Error(error?.message || String(error))
            networkError.network = true
            throw networkError
          }
          if (!response.ok) {
            let data = null
            try {
              data = await response.json()
            } catch {
              data = null
            }
            const error = new Error((data && typeof data.error === 'string' && data.error) || `HTTP ${response.status}`)
            error.status = response.status
            error.code = data?.code
            throw error
          }
          const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
          if (!contentType.startsWith('image/')) {
            const error = new Error(tr('workbench.invalidResponse'))
            error.invalidResponse = true
            throw error
          }
          const writable = await handle.createWritable()
          try {
            await writable.write(await response.blob())
            await writable.close()
          } catch (error) {
            try {
              await writable.abort()
            } catch {
              // Ignore an already-closed stream while reporting the original failure.
            }
            throw error
          }
          setDownloadNotice({
            kind: 'success',
            text: tr('workbench.downloadSaved', { name: handle.name || suggestedName }),
          })
        } catch (error) {
          setDownloadNotice({
            kind: 'error',
            text: tr('workbench.downloadSaveFailed', { message: workbenchErrorText(error, tr) }),
          })
        } finally {
          downloadBusyRef.current = false
        }
      }

      function renderLibraryItem(item) {
        const onCanvas = canvas.nodes.some((node) => node.assetId === item.id)
        const thumbnail = broken.has(item.id)
          ? h('span', { className: 'yiai-wb-broken-label' }, tr('workbench.imageUnavailable'))
          : h('img', {
            src: workbenchRequestUrl('asset', sessionId, { id: item.id }),
            alt: '',
            loading: 'lazy',
            draggable: false,
            onError: () => markBroken(item.id),
          })
        return h('article', { className: 'yiai-wb-lib-item', key: item.id },
          h('div', { className: 'yiai-wb-lib-thumb' },
            thumbnail,
            broken.has(item.id)
              ? null
              : h('a', {
                className: 'yiai-wb-lib-download',
                href: workbenchDownloadUrl(sessionId, item.id),
                download: workbenchDownloadName(item.id, item.mime),
                draggable: false,
                title: tr('workbench.downloadImage'),
                'aria-label': tr('workbench.downloadImage'),
                onClick: (event) => { void saveWorkbenchAsset(event, item.id, item.mime) },
              }, tr('workbench.download')),
          ),
          h('div', { className: 'yiai-wb-lib-meta' },
            h('span', { className: 'yiai-wb-badge' }, item.source === 'upload' ? tr('workbench.sourceUpload') : tr('workbench.sourceGenerated')),
          ),
          h('div', { className: 'yiai-wb-lib-actions' },
            h('button', {
              type: 'button',
              className: 'yiai-wb-button',
              disabled: onCanvas,
              onClick: () => addAssetToCanvas(item),
            }, onCanvas ? tr('workbench.alreadyOnCanvas') : tr('workbench.addToCanvas')),
            h('button', {
              type: 'button',
              className: 'yiai-wb-button',
              disabled: !item.canReference,
              title: item.canReference ? undefined : tr('workbench.referenceNotEligible'),
              onClick: () => addAssetAsReference(item),
            }, tr('workbench.addAsReference')),
          ),
        )
      }

      function renderCanvasNode(node, index) {
        const unavailable = broken.has(node.assetId)
        const isSelected = selected.includes(node.assetId)
        const sourceLabel = node.source === 'upload' ? tr('workbench.sourceUpload') : tr('workbench.sourceGenerated')
        const caption = node.lineage && node.lineage.references.length > 0
          ? `${sourceLabel} · ${tr('workbench.imageReferenceCount', { count: node.lineage.references.length })}`
          : sourceLabel
        return h('div', {
          key: node.assetId,
          'data-yiai-node': 'true',
          className: `yiai-wb-node${isSelected ? ' is-selected' : ''}`,
          style: { left: node.x, top: node.y, width: WORKBENCH_NODE_WIDTH, zIndex: index + 1 },
          tabIndex: 0,
          role: 'button',
          'aria-label': tr('workbench.selectAsset'),
          'aria-pressed': isSelected,
          title: node.lineage?.prompt || undefined,
          onPointerDown: (event) => handleSelectedPointerDown(event, node.assetId),
          onKeyDown: (event) => handleNodeKeyDown(event, node.assetId),
        },
        unavailable
          ? h('div', { className: 'yiai-wb-node-broken' }, tr('workbench.imageUnavailable'))
          : h('img', {
            src: workbenchRequestUrl('asset', sessionId, { id: node.assetId }),
            alt: tr('workbench.assetAlt'),
            draggable: false,
            onError: () => markBroken(node.assetId),
          }),
        h('div', { className: 'yiai-wb-node-caption' },
          h('span', { className: 'yiai-wb-node-caption-text' }, caption),
          unavailable
            ? null
            : h('a', {
              className: 'yiai-wb-node-download',
              href: workbenchDownloadUrl(sessionId, node.assetId),
              download: workbenchDownloadName(node.assetId, node.mime),
              draggable: false,
              title: tr('workbench.downloadImage'),
              'aria-label': tr('workbench.downloadImage'),
              onPointerDown: stopCanvasPointer,
              onKeyDown: (event) => event.stopPropagation(),
              onClick: (event) => { void saveWorkbenchAsset(event, node.assetId, node.mime) },
            }, tr('workbench.download')),
        ),
        )
      }

      function renderJobCard() {
        if (!job && !pending) return null
        const items = job ? asArray(job.items) : []
        const total = items.length
        const completed = items.filter((item) => !WORKBENCH_ACTIVE_STATES.has(item.state)).length
        const percent = total > 0 ? Math.round((completed / total) * 100) : 0
        const savedAssets = items.reduce((sum, item) => sum + asArray(item.assets).length, 0)
        const savedFileCount = items.reduce((sum, item) => (
          sum + (Number.isInteger(item.savedFileCount) ? item.savedFileCount : 0)
        ), 0)
        const pendingDownloads = items.reduce((sum, item) => (
          sum + (Number.isInteger(item.pendingDownloadCount) ? item.pendingDownloadCount : 0)
        ), 0)
        const allItemsSaved = total > 0 && items.every((item) => item.state === 'saved')
        const lines = []
        if (job) {
          lines.push(h('div', {
            key: 'progress',
            className: 'yiai-wb-progress',
            role: 'progressbar',
            'aria-label': tr('workbench.jobTitle'),
            'aria-valuemin': 0,
            'aria-valuemax': total,
            'aria-valuenow': completed,
          }, h('span', { style: { width: `${percent}%` } })))
          lines.push(h('div', { key: 'progressText', className: 'yiai-wb-jobProgressText' },
            tr('workbench.jobProgress', { done: completed, total })))
          if (items.length > 0) {
            lines.push(h('ul', { key: 'items', className: 'yiai-wb-jobList' },
              ...items.map((item, index) => h('li', {
                key: `${item.index}-${index}`,
                className: 'yiai-wb-jobItem',
              },
              h('span', { className: 'yiai-wb-jobItemNumber' }, `${item.index + 1}.`),
              h('span', { className: `yiai-wb-state-dot${workbenchStateClass(item.state)}`, 'aria-hidden': true }),
              h('span', null, workbenchStateLabel(item, tr)),
              )),
            ))
          }
          if (allItemsSaved && savedFileCount === savedAssets && savedAssets > 0) {
            lines.push(h('p', { key: 'savedAll', className: 'yiai-wb-success' },
              tr('workbench.jobSavedAll', { count: savedAssets })))
          } else if (savedAssets > 0) {
            lines.push(h('p', { key: 'savedSome', className: 'yiai-wb-success' },
              tr('workbench.jobHasResults', { count: savedAssets })))
          }
          if (savedFileCount > savedAssets) {
            lines.push(h('p', { key: 'unavailable', className: 'yiai-wb-warning', role: 'alert' },
              tr('workbench.jobSavedUnavailable')))
          }
          if (job.interrupted) {
            lines.push(h('p', { key: 'interrupted', className: 'yiai-wb-warning', role: 'alert' },
              tr('workbench.jobInterrupted')))
          } else if (job.active) {
            lines.push(h('p', { key: 'running', className: 'yiai-wb-hint' },
              tr('workbench.jobKeepsRunning')))
          } else if (!allItemsSaved || savedFileCount !== savedAssets) {
            lines.push(h('p', { key: 'partial', className: 'yiai-wb-error', role: 'alert' },
              tr('workbench.jobPartialFailure')))
          }
          if (pendingDownloads > 0) {
            lines.push(h('p', { key: 'pendingDownload', className: 'yiai-wb-warning' },
              tr('workbench.jobPendingDownload', { count: pendingDownloads })))
          }
        } else {
          lines.push(h('div', { key: 'preparing', className: 'yiai-wb-working', role: 'status' },
            h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
            tr('workbench.jobPreparing'),
          ))
        }
        if (jobError) {
          lines.push(h('p', { key: 'pollError', className: 'yiai-wb-error', role: 'alert' }, jobError))
          lines.push(h('p', { key: 'queryOnly', className: 'yiai-wb-hint' }, tr('workbench.jobQueryOnly')))
          lines.push(h('button', {
            key: 'retry',
            type: 'button',
            className: 'yiai-wb-button',
            onClick: () => setPollNonce((value) => value + 1),
          }, tr('workbench.jobRefresh')))
        }
        return h('section', {
          className: 'yiai-wb-job',
          'aria-live': 'polite',
          'aria-label': tr('workbench.jobTitle'),
        },
        h('div', { className: 'yiai-wb-jobHead' },
          h('div', null,
            h('h3', { className: 'yiai-wb-jobTitle' }, tr('workbench.jobTitle')),
            job ? h('div', { className: 'yiai-wb-jobId' }, tr('workbench.jobId', { id: job.jobId })) : null,
          ),
          job && job.active && !job.interrupted
            ? h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true })
            : null,
        ),
        ...lines,
        )
      }

      function renderMaskEditor() {
        const draft = maskDraft
        if (!draft) return null
        const locked = Boolean(pending) || maskSubmitting || submitting
        const toolButton = (tool, label) => h('button', {
          type: 'button',
          className: `yiai-wb-button yiai-wb-maskTool${draft.tool === tool ? ' is-active' : ''}`,
          'aria-pressed': draft.tool === tool,
          disabled: locked,
          onClick: () => setMaskTool(tool),
        }, label)
        return h('section', {
          className: 'yiai-wb-maskPane',
          'aria-label': tr('workbench.maskEditorTitle'),
        },
        h('div', { className: 'yiai-wb-maskHead' },
          h('div', { className: 'yiai-wb-maskHeading' },
            h('strong', null, tr('workbench.maskEditorTitle')),
            h('span', { className: 'yiai-wb-maskDims' }, `${draft.width} × ${draft.height}`),
          ),
          h('button', {
            type: 'button',
            className: 'yiai-wb-button yiai-wb-button-primary',
            onClick: () => {
              if (maskStrokeRef.current) return
              setMaskOpen(false)
            },
          }, tr('workbench.maskDone')),
        ),
        h('div', {
          className: 'yiai-wb-maskTools',
          role: 'toolbar',
          'aria-label': tr('workbench.maskEditorTitle'),
        },
        toolButton('paint', tr('workbench.maskBrushTool')),
        toolButton('erase', tr('workbench.maskEraserTool')),
        h('label', { className: 'yiai-wb-maskBrush' },
          h('span', null, tr('workbench.maskBrushSize', { size: draft.brush })),
          h('input', {
            type: 'range',
            min: 1,
            max: maskMaxBrush,
            step: 1,
            value: draft.brush,
            disabled: locked,
            'aria-label': tr('workbench.maskBrushLabel'),
            onChange: (event) => setMaskBrush(event.target.value),
          }),
        ),
        h('span', { className: 'yiai-wb-maskToolsSpacer' }),
        h('button', {
          type: 'button',
          className: 'yiai-wb-button',
          disabled: locked || (draft.strokes.length === 0 && draft.redo.length === 0),
          onClick: undoMaskStroke,
        }, tr('workbench.maskUndo')),
        h('button', {
          type: 'button',
          className: 'yiai-wb-button',
          disabled: locked || draft.redo.length === 0,
          onClick: redoMaskStroke,
        }, tr('workbench.maskRedo')),
        h('button', {
          type: 'button',
          className: 'yiai-wb-button',
          disabled: locked || draft.strokes.length === 0,
          onClick: clearMaskMarks,
        }, tr('workbench.maskClear')),
        ),
        h('div', { className: 'yiai-wb-maskViewport' },
          h('div', { className: 'yiai-wb-maskStage' },
            h('img', {
              className: 'yiai-wb-maskImage',
              src: workbenchRequestUrl('asset', sessionId, { id: draft.referenceId }),
              alt: tr('workbench.assetAlt'),
              draggable: false,
              onError: () => setMaskError(tr('workbench.maskReadFailed')),
            }),
            h('canvas', {
              ref: maskCanvasRef,
              className: `yiai-wb-maskCanvas${draft.tool === 'erase' ? ' is-erase' : ''}`,
              width: draft.width,
              height: draft.height,
              'aria-label': tr('workbench.maskEditorTitle'),
              onPointerDown: handleMaskPointerDown,
              onPointerMove: handleMaskPointerMove,
              onPointerUp: finishMaskStroke,
              onPointerCancel: finishMaskStroke,
              onLostPointerCapture: finishMaskStroke,
              onContextMenu: (event) => event.preventDefault(),
            }),
          ),
        ),
        h('div', { className: 'yiai-wb-maskFoot' },
          h('p', { className: 'yiai-wb-hint' }, tr('workbench.maskHint')),
          h('p', {
            className: `yiai-wb-hint${maskHasPaint ? ' yiai-wb-maskReady' : ''}`,
            role: 'status',
          }, maskHasPaint ? tr('workbench.maskReady') : tr('workbench.maskNoMarks')),
        ),
        )
      }

      function renderComposer() {
        const referenceRows = []
        canvas.references.forEach((assetId, index) => {
          const node = nodeById.get(assetId)
          if (!node) return
          const thumb = broken.has(assetId)
            ? h('span', { className: 'yiai-wb-ref-thumb is-broken', 'aria-hidden': true }, '!')
            : h('img', {
              className: 'yiai-wb-ref-thumb',
              src: workbenchRequestUrl('asset', sessionId, { id: assetId }),
              alt: tr('workbench.assetAlt'),
              draggable: false,
              onError: () => markBroken(assetId),
            })
          referenceRows.push(h('div', { key: assetId, className: 'yiai-wb-ref' },
            h('span', { className: 'yiai-wb-ref-index', 'aria-hidden': true }, String(index + 1)),
            thumb,
            h('div', { className: 'yiai-wb-ref-actions' },
              h('button', {
                type: 'button',
                className: 'yiai-wb-iconbtn',
                disabled: index === 0,
                title: tr('workbench.moveUp'),
                'aria-label': tr('workbench.moveUp'),
                onClick: () => moveReference(index, -1),
              }, '↑'),
              h('button', {
                type: 'button',
                className: 'yiai-wb-iconbtn',
                disabled: index === canvas.references.length - 1,
                title: tr('workbench.moveDown'),
                'aria-label': tr('workbench.moveDown'),
                onClick: () => moveReference(index, 1),
              }, '↓'),
              h('button', {
                type: 'button',
                className: 'yiai-wb-iconbtn',
                title: tr('workbench.removeReference'),
                'aria-label': tr('workbench.removeReference'),
                onClick: () => removeReference(assetId),
              }, '×'),
            ),
          ))
        })

        const ratioFields = []
        if (profile.supportsAspect) {
          ratioFields.push(selectField('aspect', tr('workbench.ratio'), asArray(profile.aspects), form.aspect))
        }
        if (profile.supportsResolution) {
          ratioFields.push(selectField('resolution', tr('workbench.resolution'), asArray(profile.resolutions), form.resolution))
        }
        const advancedFields = []
        if (profile.supportsQuality) {
          advancedFields.push(selectField('quality', tr('workbench.quality'), asArray(profile.qualityValues), form.quality))
        }
        if (profile.supportsBackground) {
          advancedFields.push(selectField('background', tr('workbench.background'), asArray(profile.backgroundValues), form.background))
        }
        if (profile.supportsOutputFormat) {
          advancedFields.push(selectField('outputFormat', tr('workbench.outputFormat'), asArray(profile.outputFormatValues), form.outputFormat))
        }
        const showModelWarning = Boolean(config && config.modelError && config.hasBase && config.hasApiKey)
        const pendingCanRetry = Boolean(pending?.payload) && !submitting && !maskSubmitting
          && (Boolean(submitError) || Boolean(jobError))
        const submitDisabled = submitting || maskSubmitting || (pending
          ? !pendingCanRetry
          : !configReady
            || !prompt.trim()
            || !selectedModel
            || !countValid
            || sizeConflict
            || (maskActive && (!annotationSupported || !maskHasPaint)))

        return h(Fragment, null,
          h('div', { className: 'yiai-wb-panehead' },
            h('h2', { className: 'yiai-wb-paneTitle' }, tr('workbench.compose')),
          ),
          h('div', { className: 'yiai-wb-composerBody' },
            h('div', { className: 'yiai-wb-mode' },
              h('strong', null, refCount > 0
                ? tr('workbench.modeEditText', { count: refCount })
                : tr('workbench.modeText')),
            ),
            configLoading && !config
              ? h('div', { className: 'yiai-wb-working', role: 'status' },
                h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
                tr('workbench.configLoading'),
                )
              : null,
            configError
              ? h('p', { className: 'yiai-wb-error', role: 'alert' }, configError)
              : null,
            config && (!config.hasBase || !config.hasApiKey)
              ? h('p', { className: 'yiai-wb-error', role: 'alert' }, tr('workbench.missingCredentials'))
              : null,
            h('label', { className: 'yiai-wb-field' },
              h('span', { className: 'yiai-wb-label' }, tr('workbench.model')),
              h('select', {
                value: selectedModel,
                disabled: !config,
                onChange: handleModelChange,
              },
              modelOptions.length > 0
                ? modelOptions.map((option) => h('option', { key: option.id, value: option.id }, modelOptionLabel(option, tr)))
                : h('option', { value: '' }, tr('workbench.modelUnavailable')),
              ),
            ),
            showModelWarning
              ? h('p', { className: 'yiai-wb-warning', role: 'status' },
                tr('workbench.modelListWarning', { message: config.modelError }))
              : null,
            h('label', { className: 'yiai-wb-field' },
              h('span', { className: 'yiai-wb-label' }, tr('workbench.prompt')),
              h('textarea', {
                value: prompt,
                rows: 5,
                maxLength: 16000,
                placeholder: tr('workbench.promptPlaceholder'),
                onChange: (event) => setPrompt(event.target.value),
              }),
            ),
            h('div', { className: 'yiai-wb-field' },
              h('div', { className: 'yiai-wb-fieldhead' },
                h('span', { className: 'yiai-wb-label' }, tr('workbench.references')),
                h('span', { className: 'yiai-wb-count' }, String(refCount)),
              ),
              h('div', { className: 'yiai-wb-refs' },
                referenceRows.length > 0
                  ? referenceRows
                  : h('span', { className: 'yiai-wb-hint' }, tr('workbench.referencesEmpty')),
              ),
              h('p', { className: 'yiai-wb-hint' }, tr('workbench.referencesHint')),
              refCount > 0 && annotationSupported
                ? h('div', { className: 'yiai-wb-maskActions' },
                  h('button', {
                    type: 'button',
                    className: 'yiai-wb-button',
                    disabled: maskLoading || maskOpen || Boolean(pending) || submitting || maskSubmitting,
                    onClick: () => { void openMaskEditor() },
                  },
                  maskLoading
                    ? h(Fragment, null,
                      h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
                      tr('workbench.maskLoading'),
                      )
            : maskOpen
              ? (markupMode ? tr('workbench.markupOpen') : tr('workbench.maskEditing'))
              : maskMatchesFirst && maskDraft
                ? (markupMode ? tr('workbench.markupOpen') : tr('workbench.maskContinue'))
                : (markupSupported ? tr('workbench.markupOpen') : tr('workbench.maskOpen')),
                  ),
                  maskDraft && maskMatchesFirst && !maskOpen
                    ? h('button', {
                      type: 'button',
                      className: 'yiai-wb-button yiai-wb-button-subtle',
                      disabled: maskLoading || maskSubmitting || submitting
                        || (maskDraft.strokes.length === 0 && maskDraft.redo.length === 0),
                      onClick: clearMaskMarks,
                    }, tr('workbench.maskClear'))
                    : null,
                  )
                : null,
              maskError
                ? h('p', { className: 'yiai-wb-error', role: 'alert' }, maskError)
                : null,
              refCount > 0 && config && !annotationSupported && !maskActive
                ? h('p', { className: 'yiai-wb-hint' }, tr('workbench.maskModelHint'))
                : null,
              maskActive
                ? h('p', {
                  className: annotationSupported && maskHasPaint ? 'yiai-wb-hint yiai-wb-maskReady' : 'yiai-wb-error',
                  role: annotationSupported && maskHasPaint ? 'status' : 'alert',
                }, tr(!maskSupported
                  ? 'workbench.maskModelUnsupported'
                  : maskHasPaint
                    ? 'workbench.maskAttached'
                    : 'workbench.maskEmpty'))
                : null,
              pending?.payload?.mask
                ? h('p', { className: 'yiai-wb-hint' }, tr('workbench.maskPending'))
                : null,
            ),
            ratioFields.length > 0
              ? h('div', { className: 'yiai-wb-row' }, ...ratioFields)
              : null,
            h('label', { className: 'yiai-wb-field' },
              h('span', { className: 'yiai-wb-label' }, tr('workbench.size')),
              h('input', {
                type: 'text',
                value: form.size,
                placeholder: tr('workbench.sizePlaceholder'),
                onChange: (event) => handleFieldChange('size', event.target.value),
              }),
              h('p', { className: 'yiai-wb-hint' }, tr('workbench.defaultOptionHint')),
            ),
            advancedFields.length > 0
              ? h('details', { className: 'yiai-wb-details' },
                h('summary', null, tr('workbench.moreOptions')),
                h('div', { className: 'yiai-wb-detailsBody' }, ...advancedFields),
                )
              : null,
            h('label', { className: 'yiai-wb-field' },
              h('span', { className: 'yiai-wb-label' }, tr('workbench.count')),
              h('input', {
                type: 'number',
                min: 1,
                max: maxCount,
                step: 1,
                value: form.count,
                onChange: (event) => setForm((current) => ({ ...current, count: event.target.value })),
              }),
              h('p', { className: 'yiai-wb-hint' }, tr('workbench.countHint', { max: maxCount })),
              !countValid
                ? h('p', { className: 'yiai-wb-error', role: 'alert' },
                  tr('workbench.maxCountError', { max: maxCount }))
                : null,
            ),
            renderJobCard(),
            submitError
              ? h('p', { className: 'yiai-wb-error', role: 'alert' }, submitError)
              : null,
            pending && !pending.payload
              ? h('p', { className: 'yiai-wb-error', role: 'alert' }, tr('workbench.pendingUnavailable'))
              : null,
            pendingCanRetry
              ? h('p', { className: 'yiai-wb-hint' }, tr('workbench.retrySameHint'))
              : null,
            h('p', { className: 'yiai-wb-hint' }, tr('workbench.paidNotice')),
            h('button', {
              type: 'button',
              className: 'yiai-wb-button yiai-wb-button-primary yiai-wb-submit',
              disabled: submitDisabled,
              'aria-busy': submitting || maskSubmitting || undefined,
              onClick: () => { void handleSubmit() },
            },
            submitting
              ? h(Fragment, null,
                h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
                tr('workbench.submitting'),
                )
              : maskSubmitting
                ? h(Fragment, null,
                  h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
                  tr('workbench.maskPreparing'),
                  )
              : pending
                ? pendingCanRetry
                  ? tr('workbench.retrySame')
                  : h(Fragment, null,
                    h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
                    tr('workbench.submitWaiting'),
                    )
              : tr('workbench.submit'),
            ),
          ),
        )
      }

      const viewport = canvas.viewport
      const worldStyle = {
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
      }
      const canvasStyle = {
        backgroundImage: 'radial-gradient(circle, var(--dsw-alias-border-l2) 1px, transparent 1px)',
        backgroundSize: `${24 * viewport.scale}px ${24 * viewport.scale}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
      }
      const zoomLabel = `${Math.round(viewport.scale * 100)}%`

      return h('div', {
        className: 'yiai-wb',
        'data-yiai-workbench': 'true',
        'data-conversation-composer-overlay': '',
      },
        h('style', null, CSS),
        h('header', { className: 'yiai-wb-head' },
          h('div', { className: 'yiai-wb-heading' },
            h('h2', { className: 'yiai-wb-title' }, tr('workbench.title')),
            h('p', { className: 'yiai-wb-subtitle' }, tr('workbench.subtitle')),
          ),
          h('button', {
            type: 'button',
            className: 'yiai-wb-button',
            disabled: refreshing,
            onClick: refreshAll,
          },
          refreshing ? h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }) : null,
          refreshing ? tr('workbench.refreshing') : tr('workbench.refresh'),
          ),
        ),
        h('div', {
          className: 'yiai-wb-body',
          style: { '--yiai-wb-library-width': `${libraryWidth}px` },
        },
          h('aside', { className: 'yiai-wb-pane yiai-wb-library', 'aria-label': tr('workbench.library') },
            h('div', { className: 'yiai-wb-panehead' },
              h('h2', { className: 'yiai-wb-paneTitle' },
                tr('workbench.library'),
                h('span', { className: 'yiai-wb-count' }, tr('workbench.libraryCount', { count: libraryTotal })),
              ),
            ),
            h('div', {
              className: 'yiai-wb-libraryList',
            },
              libraryError
                ? h('p', { className: 'yiai-wb-error', role: 'alert' }, libraryError)
                : null,
              libraryLoading && library.length === 0
                ? h('div', { className: 'yiai-wb-working', role: 'status' },
                  h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }),
                  tr('workbench.loadingLibrary'),
                  )
                : null,
              !libraryLoading && !libraryError && library.length === 0
                ? h('p', { className: 'yiai-wb-hint yiai-wb-pad' }, tr('workbench.libraryEmpty'))
                : null,
              libraryTruncated
                ? h('p', { className: 'yiai-wb-hint yiai-wb-pad' },
                  tr('workbench.libraryTruncated', { count: library.length }))
                : null,
              library.length > 0
                ? h('div', { className: 'yiai-wb-libraryRows' }, ...library.map(renderLibraryItem))
                : null,
            ),
            h('div', { className: 'yiai-wb-upload' },
              h('input', {
                ref: fileInputRef,
                type: 'file',
                className: 'yiai-wb-file',
                accept: 'image/png,image/jpeg,image/webp',
                'aria-label': tr('workbench.uploadReference'),
                onChange: handleFileChange,
              }),
              h('button', {
                type: 'button',
                className: 'yiai-wb-button',
                disabled: uploading,
                onClick: () => fileInputRef.current?.click(),
              },
              uploading ? h('span', { className: 'yiai-wb-spinner', 'aria-hidden': true }) : null,
              uploading ? tr('workbench.uploading') : tr('workbench.uploadReference'),
              ),
              h('p', { className: 'yiai-wb-hint' }, tr('workbench.uploadHint')),
              uploadError
                ? h('p', { className: 'yiai-wb-error', role: 'alert' }, uploadError)
                : null,
            ),
            h('div', {
              className: `yiai-wb-library-resizer${resizingLibrary ? ' is-active' : ''}`,
              role: 'separator',
              tabIndex: 0,
              'aria-label': tr('workbench.resizeLibrary'),
              'aria-orientation': 'vertical',
              'aria-valuemin': WORKBENCH_LIBRARY_MIN_WIDTH,
              'aria-valuemax': WORKBENCH_LIBRARY_MAX_WIDTH,
              'aria-valuenow': libraryWidth,
              title: tr('workbench.resizeLibrary'),
              onPointerDown: startLibraryResize,
              onPointerMove: moveLibraryResize,
              onPointerUp: endLibraryResize,
              onPointerCancel: endLibraryResize,
              onLostPointerCapture: endLibraryResize,
              onKeyDown: handleLibraryResizeKeyDown,
            }),
          ),
          maskOpen && maskDraft
            ? renderMaskEditor()
            : h('section', {
            ref: canvasRef,
            className: `yiai-wb-canvas${panning ? ' is-panning' : ''}`,
            style: canvasStyle,
            'aria-label': tr('workbench.canvas'),
            onPointerDown: handleCanvasPointerDown,
            onPointerMove: handlePointerMove,
            onPointerUp: endPointerDrag,
            onPointerCancel: endPointerDrag,
          },
          h('div', { className: 'yiai-wb-world', style: worldStyle },
            ...canvas.nodes.map(renderCanvasNode),
          ),
          canvas.nodes.length === 0
            ? h('div', { className: 'yiai-wb-canvas-empty' },
              h('strong', null, tr('workbench.canvasEmptyTitle')),
              h('span', null, tr('workbench.canvasEmptyBody')),
              )
            : null,
          h('div', { className: 'yiai-wb-canvas-top', onPointerDown: stopCanvasPointer },
            selected.length > 0
              ? h('div', {
                className: 'yiai-wb-toolbar',
                role: 'toolbar',
                'aria-label': tr('workbench.canvasTools'),
              },
              h('span', null, tr('workbench.selectedCount', { count: selected.length })),
              h('button', {
                type: 'button',
                className: 'yiai-wb-button',
                onClick: addSelectedAsReferences,
              }, tr('workbench.addSelectedAsReference')),
              h('button', {
                type: 'button',
                className: 'yiai-wb-button',
                onClick: removeSelectedNodes,
              }, tr('workbench.removeSelected')),
              )
              : h('div', { className: 'yiai-wb-toolbar yiai-wb-toolbar-hint' }, tr('workbench.canvasHint')),
            actionError
              ? h('div', { className: 'yiai-wb-toolbar yiai-wb-toolbar-error', role: 'alert' }, actionError)
              : null,
            downloadNotice
              ? h('div', {
                className: `yiai-wb-toolbar ${downloadNotice.kind === 'error' ? 'yiai-wb-toolbar-error' : 'yiai-wb-toolbar-success'}`,
                role: downloadNotice.kind === 'error' ? 'alert' : 'status',
              }, downloadNotice.text)
              : null,
          ),
          h('div', { className: 'yiai-wb-zoombar', onPointerDown: stopCanvasPointer },
            h('button', {
              type: 'button',
              className: 'yiai-wb-iconbtn',
              disabled: viewport.scale <= WORKBENCH_MIN_SCALE + 0.001,
              title: tr('workbench.zoomOut'),
              'aria-label': tr('workbench.zoomOut'),
              onClick: () => zoomWorkbenchAtCenter(0.8),
            }, '−'),
            h('span', { className: 'yiai-wb-zoomvalue', 'aria-hidden': true }, zoomLabel),
            h('button', {
              type: 'button',
              className: 'yiai-wb-iconbtn',
              disabled: viewport.scale >= WORKBENCH_MAX_SCALE - 0.001,
              title: tr('workbench.zoomIn'),
              'aria-label': tr('workbench.zoomIn'),
              onClick: () => zoomWorkbenchAtCenter(1.25),
            }, '＋'),
            h('button', {
              type: 'button',
              className: 'yiai-wb-button',
              onClick: resetWorkbenchView,
            }, tr('workbench.zoomReset')),
            h('button', {
              type: 'button',
              className: 'yiai-wb-button',
              onClick: fitWorkbenchView,
            }, tr('workbench.fitView')),
          ),
          ),
          h('aside', { className: 'yiai-wb-pane yiai-wb-composer', 'aria-label': tr('workbench.compose') },
            renderComposer(),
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
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'yiai-tools-workbench',
          order: 25,
          label: () => ctx.locale.bind(NS)('workbench.tab'),
          locale: NS,
        }, WorkbenchView))
      },
    }
  },
})
