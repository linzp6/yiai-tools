window.__ModuleLoader__.load({
  id: 'yiai-image-gen',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { Fragment, useEffect, useId, useRef, useState } = React

    const NS = 'yiai-image-gen'
    const CONFIG_ROUTE = 'yiai-image-gen/config'

    const zh = {
      'imageConfig.button': '生图配置',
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
    }

    const en = {
      'imageConfig.button': 'Image settings',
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
.yiai-imgcfg-field select,
.yiai-imgcfg-field input[type="text"] {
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
.yiai-imgcfg-field input[type="text"]:disabled {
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
.yiai-imgcfg-field input[type="text"]:focus-visible {
  outline: 2px solid var(--dsw-alias-link);
  outline-offset: 1px;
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

    function isMissingCredentialError(data) {
      return data?.modelErrorCode === 'missing_credentials'
        || data?.modelErrorCode === 'missing_base_url'
        || data?.modelErrorCode === 'missing_api_key'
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
      const abortRef = useRef(null)
      const dialogRef = useRef(null)
      const draftsRef = useRef({})
      const headingId = useId()
      const subtitleId = useId()
      const feedbackId = useId()

      async function load() {
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        draftsRef.current = {}
        setLoading(true)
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

      useEffect(() => {
        if (!open) return undefined
        void load()
        return () => {
          abortRef.current?.abort()
          abortRef.current = null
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
        setLoading(false)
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
        if (!data || !form || saving) return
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
        const showNoModels = !modelError && asArray(data.models).length === 0
        const disabled = saving || loading
        return h('div', { className: 'yiai-imgcfg-body' },
          h('label', { className: 'yiai-imgcfg-field' },
            h('span', { className: 'yiai-imgcfg-label' }, tr('imageConfig.model')),
            h('select', {
              value: form.model,
              disabled,
              onChange: handleModelChange,
            }, modelOptions.map((model) => h('option', {
              key: model.id,
              value: model.id,
            }, modelOptionLabel(model, tr)))),
          ),
          data.defaultModelSource === 'default'
            ? h('p', { className: 'yiai-imgcfg-note' }, tr('imageConfig.modelNotChosen'))
            : null,
          modelError
            ? h(Fragment, null,
              h('p', {
                className: 'yiai-imgcfg-note yiai-imgcfg-error',
                role: 'alert',
              }, modelError),
              !isMissingCredentialError(data)
                ? h('p', { className: 'yiai-imgcfg-note' }, tr('imageConfig.reopenToRetry'))
                : null,
            )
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
          h('p', { className: 'yiai-imgcfg-footnote' }, tr('imageConfig.footnote')),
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
          'aria-busy': isLoading || saving,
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
              'aria-disabled': saving || undefined,
              onClick: () => { void save() },
            }, saving ? tr('imageConfig.saving') : tr('imageConfig.save')),
          )
          : null,
        ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const store = createOpenStore()
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'yiai-image-gen: image config dictionaries')
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'yiai-image-gen-settings',
          order: 20,
          locale: NS,
          inject: () => ({ store }),
        }, ImageSettingsTrigger))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'yiai-image-gen-settings-dialog',
          locale: NS,
          inject: () => ({ store }),
        }, ImageSettingsDialog))
      },
    }
  },
})
