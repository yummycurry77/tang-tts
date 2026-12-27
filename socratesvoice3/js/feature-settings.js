import { PROVIDERS, DEFAULTS, providerFor, featureConfig } from './settings.js?v=feature-models-20261203'
import { listModels, generateReply, generateStructuredText, generateVisionReply } from './gemini-client.js?v=feature-models-20261203'
import { generateSearchQuery, searchWeb } from './search-client.js?v=feature-models-20261203'

const LABELS = { chat: '對話', lesson: '教材', board: '白板', search: 'Google Search' }
const TEST_IMAGE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a5kAAAAASUVORK5CYII='

export function mountFeatureSettings(container, { getSettings, updateFeature, getSearchConfig }) {
  const panels = new Map()
  for (const [id, label] of Object.entries(LABELS)) {
    const section = document.createElement('details')
    section.className = 'feature-settings'
    section.innerHTML = `<summary>${label}${id === 'board' ? '（需支援視覺輸入）' : ''}<span data-field="summary"></span></summary><div class="settings-grid"><label class="field"><span>AI 供應商</span><select data-field="provider"></select></label><label class="field"><span>模型 ID</span><input data-field="modelId" type="text" spellcheck="false" placeholder="輸入模型 ID" /></label><label class="field field-wide"><span>API Base URL</span><input data-field="baseUrl" type="url" spellcheck="false" /></label></div><p class="provider-hint" data-field="key-status"></p><div class="settings-actions"><button class="small-button" type="button" data-action="list">讀取模型</button><button class="small-button" type="button" data-action="test">測試 ${label} 模型</button>${id === 'search' ? '<button class="small-button" type="button" data-action="search-test">測試 Google 搜尋</button>' : ''}</div><div class="model-results" data-field="result" aria-live="polite"></div>`
    const field = name => section.querySelector(`[data-field="${name}"]`)
    const provider = field('provider'), model = field('modelId'), base = field('baseUrl'), status = field('key-status'), result = field('result')
    for (const item of PROVIDERS) {
      const option = document.createElement('option'); option.value = item.id; option.textContent = item.label; option.disabled = item.disabled; provider.append(option)
    }
    const updateSummary = config => { field('summary').textContent = `${providerFor(config.provider).label} · ${config.modelId || '尚未選擇模型'}` }
    const render = () => {
      const config = featureConfig(getSettings(), id)
      updateSummary(config)
      provider.value = config.provider; model.value = config.modelId; base.value = config.baseUrl
      status.textContent = `${providerFor(config.provider).label} 金鑰${config.apiKey ? '已設定' : '尚未設定，請至快速設定輸入'}。${id === 'board' ? '請選擇支援影像輸入的模型。' : ''}`
    }
    provider.addEventListener('change', () => { const p = providerFor(provider.value); updateFeature(id, { provider: p.id, baseUrl: p.defaultBaseUrl, modelId: DEFAULTS[p.id] || '' }); result.textContent = ''; render() })
    for (const input of [model, base]) input.addEventListener('input', () => { updateFeature(id, { [input.dataset.field]: input.value.trim() }); updateSummary(featureConfig(getSettings(), id)); result.textContent = '' })
    const run = async (button, work) => {
      const current = () => JSON.stringify([featureConfig(getSettings(), id), getSearchConfig()])
      const snapshot = current()
      button.disabled = true; result.textContent = '測試中…'
      try {
        const output = await work()
        if (snapshot === current()) {
          result.replaceChildren()
          if (Array.isArray(output)) {
            const note = document.createElement('p'); note.textContent = output.length ? `已讀取 ${output.length} 個模型，請選擇或自行輸入模型 ID。` : '沒有可列舉的模型，請自行輸入模型 ID。'; result.append(note)
            if (output.length) {
              const list = document.createElement('select'); list.setAttribute('aria-label', `${label}可用模型`)
              const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = '選擇模型'; list.append(placeholder)
              for (const item of output) { const option = document.createElement('option'); option.value = item.id; option.textContent = `${item.displayName || item.id}（${item.id}）`; list.append(option) }
              list.value = output.some(item => item.id === model.value) ? model.value : ''
              list.addEventListener('change', () => { if (list.value) { updateFeature(id, { modelId: list.value }); render() } }); result.append(list)
            }
          } else result.textContent = output
        }
      } catch (error) {
        if (snapshot === current()) result.textContent = `測試失敗：${error instanceof Error ? error.message : String(error)}`
      } finally { button.disabled = false }
    }
    section.querySelector('[data-action="list"]').addEventListener('click', event => run(event.currentTarget, () => listModels(featureConfig(getSettings(), id))))
    section.querySelector('[data-action="test"]').addEventListener('click', event => run(event.currentTarget, async () => {
      const config = featureConfig(getSettings(), id)
      let reply
      if (id === 'board') reply = await generateVisionReply(config, { image: TEST_IMAGE, prompt: '請簡短描述這張測試圖片。' })
      else if (id === 'search') reply = `測試關鍵詞：${await generateSearchQuery(config, [], '搜尋長庚大學')}`
      else if (id === 'lesson') {
        const text = await generateStructuredText(config, [{ role: 'user', content: '測試教材：植物需要陽光。請給出一個提問。' }], { system: '只輸出 JSON，格式為 {"question":"問題"}。' })
        let parsed
        try { parsed = JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) } catch { throw new Error('模型連線成功，但未能回傳教材功能需要的 JSON 格式。') }
        if (typeof parsed.question !== 'string' || !parsed.question.trim()) throw new Error('模型連線成功，但教材測試回覆缺少問題。')
        reply = parsed.question
      } else reply = await generateReply(config, [{ role: 'user', content: '請只回覆：連線成功。' }], { mode: 'general' })
      return `模型測試成功：${reply.slice(0, 100)}`
    }))
    section.querySelector('[data-action="search-test"]')?.addEventListener('click', event => run(event.currentTarget, async () => {
      const response = await searchWeb({ ...getSearchConfig(), query: '長庚大學' })
      return `Google 搜尋連線成功，取得 ${response.items.length} 筆結果。`
    }))
    container.append(section); panels.set(id, { render })
    render()
  }
  return () => { for (const panel of panels.values()) panel.render() }
}
