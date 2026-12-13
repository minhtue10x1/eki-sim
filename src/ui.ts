import { isMobile } from './device'
import { PRESETS, timeOfDay, TIME_MODES, type TimeMode } from './timeOfDay'
import { getStation } from './stationConfig'

const messages = {
  ja: {
    controls: { timeTitle: '時間帯' },
    touch: { crouch: 'かがむ', mute: '消音', restart: '最初から', perf: '負荷表示' },
    canvas: '鶴見駅 京浜東北線ホーム。クリックして開始。マウスで見回す。WASD で移動、Shift で早歩き、C でかがむ、T または 1〜4 で時間帯を切り替え、R で最初から、M で消音、P で負荷表示、H で操作表示、Esc でマウスを解放。',
    titlePrefix: '鶴見駅',
    titleSuffix: '｜ Tsurumi, Yokohama',
    nextLabel: '時間帯を切り替え',
    webgpu: 'WebGPU を起動できません。WebGPU 対応ブラウザとハードウェア アクセラレーションを有効にしてください。',
    hdr: 'HDR 描画に対応した GPU が必要です。',
    lost: '描画の準備中に GPU との接続が切れました。ページを再読み込みしてください。',
    compression: '圧縮テクスチャの表示には次の機能が必要です。',
    load: '駅のデータを読み込めませんでした。ページを再読み込みしてください。',
  },
  en: {
    controls: { timeTitle: 'Time of day' },
    touch: { crouch: 'Crouch', mute: 'Mute', restart: 'Restart', perf: 'Stats' },
    canvas: 'Tsurumi Station Keihin-Tōhoku Line platform. Click to start. Look around with the mouse. Use WASD to move, Shift to walk faster, C to crouch, T or 1-4 to switch time of day, R to restart, M to mute, P to toggle stats, H to show controls, and Esc to release the mouse.',
    titlePrefix: 'Tsurumi Station',
    titleSuffix: '| Yokohama',
    nextLabel: 'Switch time',
    webgpu: 'WebGPU could not start. Use a WebGPU-capable browser with hardware acceleration enabled.',
    hdr: 'This scene requires a GPU that supports HDR rendering.',
    lost: 'The graphics context was lost during startup. Reload the page to try again.',
    compression: 'Your GPU needs this feature to display compressed textures.',
    load: 'Could not load the station. Reload the page to try again.',
  },
}

export class StartupError extends Error {
  constructor(readonly reason: 'webgpu' | 'hdr' | 'compression' | 'lost', readonly detail = '', cause?: unknown) {
    super(reason + ' ' + detail, { cause })
  }
}

export function stationUI() {
  if (isMobile) document.body.classList.add('mobile')
  const timeBar = document.getElementById('timeBar')!
  const year = document.getElementById('year')!
  const era = document.getElementById('era')!
  const next = document.getElementById('destination')!
  const mobileCross = document.getElementById('mobileCross')!
  const touchUI = document.getElementById('touchUI')!
  const btnCrouch = document.getElementById('btnCrouch')!
  const btnMute = document.getElementById('btnMute')!
  const btnRestart = document.getElementById('btnRestart')!
  const btnPerf = document.getElementById('btnPerf')!
  const cross = document.querySelector<HTMLButtonElement>('#cross')!
  const loading = document.getElementById('loading')!
  const line = loading.querySelector<HTMLElement>('.line')!

  const timeButtons = new Map<TimeMode, HTMLButtonElement>()
  for (const mode of TIME_MODES) {
    const btn = document.getElementById('tod-' + mode) as HTMLButtonElement | null
    if (btn) {
      timeButtons.set(mode, btn)
      btn.onclick = () => timeOfDay.set(mode)
    }
  }

  let text = messages.en
  let lastMode: TimeMode = timeOfDay.mode
  let finish = 0
  let failure: StartupError | 'load' | undefined
  let peekTimer = 0
  let onPerfToggle: (() => boolean) | undefined

  function isJa() {
    return document.documentElement.lang === 'ja'
  }

  function updateTimeUI(showToast = false, now = 0) {
    const st = getStation()
    const preset = PRESETS[timeOfDay.mode]
    const label = isJa() ? preset.ja : preset.en
    year.textContent = preset.clock
    era.textContent = `${st.ja} · ${label} · 2026`
    next.textContent = `${text.nextLabel} (${label})`
    mobileCross.textContent = `${preset.clock} ${label}`
    mobileCross.hidden = false
    for (const [mode, btn] of timeButtons) {
      btn.textContent = isJa() ? PRESETS[mode].ja : PRESETS[mode].en
      btn.setAttribute('aria-pressed', String(mode === timeOfDay.mode))
    }
    const title = isJa()
      ? `${st.ja}駅 (${st.lineJa}) ${preset.clock}`
      : `${st.en} Station (${st.lineEn}) ${preset.clock}`
    if (document.title !== title) document.title = title
    if (showToast) {
      finish = now + 2.1
      if (!document.body.classList.contains('help')) {
        timeBar.classList.add('peek')
        clearTimeout(peekTimer)
        peekTimer = window.setTimeout(() => timeBar.classList.remove('peek'), 1800)
      }
    }
  }

  function localize() {
    text = isJa() ? messages.ja : messages.en
    for (const [id, label] of Object.entries(text.controls)) {
      const el = document.getElementById(id)
      if (el) el.textContent = label
    }
    btnCrouch.setAttribute('aria-label', text.touch.crouch)
    btnMute.setAttribute('aria-label', text.touch.mute)
    btnRestart.setAttribute('aria-label', text.touch.restart)
    btnPerf.setAttribute('aria-label', text.touch.perf)
    const st = getStation()
    document.querySelector('canvas')!.setAttribute(
      'aria-label',
      isJa()
        ? `${st.ja}駅 ${st.lineJa}ホーム。${text.canvas}`
        : `${st.en} Station ${st.lineEn} platform. ${text.canvas}`
    )
    updateTimeUI(false)
    if (failure) {
      document.getElementById('status')!.textContent =
        failure === 'load' ? text.load : [text[failure.reason], failure.detail].filter(Boolean).join(' ')
    }
  }

  localize()
  window.addEventListener('languagechange', localize)

  return {
    ready() {
      cross.disabled = false
      touchUI.setAttribute('aria-hidden', String(!isMobile))
      document.body.classList.add('ready')
    },
    bindPerf(handler: () => boolean) {
      onPerfToggle = handler
      btnPerf.onclick = () => {
        const on = handler()
        btnPerf.setAttribute('aria-pressed', String(on))
      }
    },
    syncPerf(on: boolean) {
      btnPerf.setAttribute('aria-pressed', String(on))
    },
    togglePerf() {
      const on = onPerfToggle?.()
      if (typeof on === 'boolean') btnPerf.setAttribute('aria-pressed', String(on))
    },
    progress(percent: number) {
      line.style.setProperty('--progress', String(percent / 100))
      line.setAttribute('aria-valuenow', String(Math.round(percent)))
    },
    display(t: number) {
      if (lastMode !== timeOfDay.mode) {
        lastMode = timeOfDay.mode
        updateTimeUI(true, t)
      }
      document.body.classList.toggle('travel', t < finish)
    },
    fail(error: unknown) {
      if (failure instanceof StartupError && failure.reason === 'lost') return
      failure = error instanceof StartupError ? error : 'load'
      loading.classList.add('failed')
      localize()
    },
  }
}
