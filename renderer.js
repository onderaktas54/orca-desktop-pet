'use strict'

const bubbleEl = document.getElementById('bubble')
const statusDotEl = document.getElementById('status-dot')
const bubbleTitleEl = document.getElementById('bubble-title')
const bubbleAgeEl = document.getElementById('bubble-age')
const bubbleBodyEl = document.getElementById('bubble-body')
const btnRefresh = document.getElementById('btn-refresh')
const btnBubbleToggle = document.getElementById('btn-bubble-toggle')
const btnBubbleHide = document.getElementById('btn-bubble-hide')
const btnMascotPicker = document.getElementById('btn-mascot-picker')
const btnTogglePanels = document.getElementById('btn-toggle-panels')
const btnCloseApp = document.getElementById('btn-close-app')
const petZoneEl = document.getElementById('pet-zone')
const petSpriteWrap = document.getElementById('pet-sprite-wrap')
const petImg = document.getElementById('pet-img')
const petSheet = document.getElementById('pet-sheet')
const mascotPopoverEl = document.getElementById('mascot-popover')
const btnMascotClose = document.getElementById('btn-mascot-close')
const mascotGridEl = document.getElementById('mascot-grid')
const chatPopoverEl = document.getElementById('chat-popover')
const btnChatPickerClose = document.getElementById('btn-chat-picker-close')
const chatListEl = document.getElementById('chat-list')
const petContextMenuEl = document.getElementById('pet-context-menu')
const ctxMenuCloseBtn = document.getElementById('ctx-menu-close')
const ctxMascotBtn = document.getElementById('ctx-mascot')
const ctxChatBtn = document.getElementById('ctx-chat')
const ctxTogglePanelsBtn = document.getElementById('ctx-toggle-panels')
const ctxToggleLabelEl = document.getElementById('ctx-toggle-label')
const ctxCloseBtn = document.getElementById('ctx-close')
const chatboxEl = document.getElementById('chatbox')
const btnChatPicker = document.getElementById('btn-chat-picker')
const chatPickerDot = document.getElementById('chat-picker-dot')
const btnSteer = document.getElementById('btn-steer')
const chatInput = document.getElementById('chat-input')
const btnSend = document.getElementById('btn-send')
const chatFeedback = document.getElementById('chat-feedback')

const state = {
  agents: [],
  selectedSessionId: null,
  /** True when the user had a draft targeting a session that disappeared; blocks silent retargeting. */
  targetInvalidated: false,
  panelsCollapsed: false,
  bubbleHidden: false,
  bubbleExpanded: false,
  steerNow: false,
  sending: false,
  lastSeenMessageBySession: new Map(),
  fullReplyBySession: new Map(),
  readTokenBySession: new Map(),
  celebratingUntil: 0,
  celebrateTimer: null,
  mascots: [],
  selectedMascotId: null,
  uiTheme: 'spatial',
  petSize: 'm',
  mascotPickerOpen: false,
  chatPickerOpen: false,
  contextMenuOpen: false,
  sheetTimer: null,
  sheetKey: '',
  sheetFrame: 0,
  pollTimer: null,
  pollInFlight: false,
  pollQueued: false,
  pollSeq: 0
}

// Click-through management based purely on pointer hit tests + active drag / open native select.
const hoveredZones = new Set()
let isDragging = false
let dragExceededThreshold = false

function isPanelsTucked() {
  return state.panelsCollapsed || (isDragging && dragExceededThreshold)
}

function attachGlassGlare(el) {
  el.addEventListener('pointermove', (e) => {
    if (typeof el.getBoundingClientRect !== 'function' || typeof el.style?.setProperty !== 'function') return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const gx = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
    const gy = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100))
    el.style.setProperty('--gx', `${gx.toFixed(1)}%`)
    el.style.setProperty('--gy', `${gy.toFixed(1)}%`)
  })
}

function updateIgnoreMouse() {
  const shouldCapture = isDragging || hoveredZones.size > 0
  window.orcaPet.setIgnoreMouse(!shouldCapture)
}

function registerInteractiveZone(el) {
  el.addEventListener('mouseenter', () => {
    if (el.classList.contains('collapsed') || el.classList.contains('hidden')) return
    hoveredZones.add(el)
    updateIgnoreMouse()
  })
  el.addEventListener('mouseleave', () => {
    hoveredZones.delete(el)
    updateIgnoreMouse()
  })
}

registerInteractiveZone(bubbleEl)
registerInteractiveZone(petZoneEl)
registerInteractiveZone(chatboxEl)
registerInteractiveZone(mascotPopoverEl)
registerInteractiveZone(chatPopoverEl)
registerInteractiveZone(petContextMenuEl)
attachGlassGlare(bubbleEl)
attachGlassGlare(chatboxEl)
attachGlassGlare(mascotPopoverEl)
attachGlassGlare(chatPopoverEl)
attachGlassGlare(petContextMenuEl)

const VALID_THEMES = new Set([
  'spatial',
  'obsidian',
  'clear',
  'aurora',
  'sakura',
  'amber',
  'fluted',
  'chrome',
  'frosted-ice',
  'cyber-hud',
  'marshmallow',
  'grimoire',
  'pixel-rpg',
  'swiss-leica'
])
const PET_SIZE_PX = { s: 108, m: 140, l: 168, xl: 192 }

function getPetDisplaySize() {
  return PET_SIZE_PX[state.petSize] || PET_SIZE_PX.m
}

function applyUiTheme(theme, { save = true } = {}) {
  const next = VALID_THEMES.has(theme) ? theme : 'spatial'
  state.uiTheme = next
  if (document.body && document.body.dataset) {
    document.body.dataset.theme = next
  }
  if (typeof petContextMenuEl.querySelectorAll === 'function') {
    for (const btn of petContextMenuEl.querySelectorAll('[data-theme-choice]')) {
      btn.classList.toggle('active', btn.dataset.themeChoice === next)
    }
  }
  if (save) {
    safeSavePrefs({ uiTheme: next })
  }
}

function applyPetSize(sizeKey, { save = true } = {}) {
  const next = Object.prototype.hasOwnProperty.call(PET_SIZE_PX, sizeKey) ? sizeKey : 'm'
  state.petSize = next
  const px = PET_SIZE_PX[next]
  if (document.documentElement?.style?.setProperty) {
    document.documentElement.style.setProperty('--pet-size', `${px}px`)
  }
  if (typeof petContextMenuEl.querySelectorAll === 'function') {
    for (const btn of petContextMenuEl.querySelectorAll('[data-size-choice]')) {
      btn.classList.toggle('active', btn.dataset.sizeChoice === next)
    }
  }
  // Force spritesheet geometry resync so background-size & frame offset match the new size immediately.
  state.sheetKey = ''
  if (save) {
    safeSavePrefs({ petSize: next })
  }
  renderPetAndBubble()
}

function setContextMenuOpen(open) {
  state.contextMenuOpen = Boolean(open)
  if (state.contextMenuOpen) {
    if (state.mascotPickerOpen) void setMascotPickerOpen(false)
    if (state.chatPickerOpen) setChatPickerOpen(false)
    ctxToggleLabelEl.textContent = state.panelsCollapsed ? 'Show' : 'Hide'
    applyUiTheme(state.uiTheme, { save: false })
    if (typeof petContextMenuEl.querySelectorAll === 'function') {
      for (const btn of petContextMenuEl.querySelectorAll('[data-size-choice]')) {
        btn.classList.toggle('active', btn.dataset.sizeChoice === state.petSize)
      }
    }
    petContextMenuEl.classList.remove('hidden')
  } else {
    petContextMenuEl.classList.add('hidden')
    hoveredZones.delete(petContextMenuEl)
  }
  updateIgnoreMouse()
}

function safeSavePrefs(patch) {
  void window.orcaPet.savePrefs(patch).catch(() => {
    // Non-fatal preference write failure.
  })
}

function formatRelativeTime(ts) {
  if (!ts || !Number.isFinite(ts)) return ''
  const diff = Math.max(0, Date.now() - ts)
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h`
  return `${Math.floor(hrs / 24)}d`
}

function cleanPreviewText(raw) {
  if (!raw) return ''
  return String(raw)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

function setFeedback(text, tone = '') {
  if (!text) {
    chatFeedback.classList.add('hidden')
    chatFeedback.textContent = ''
    chatFeedback.className = 'chat-feedback hidden'
    return
  }
  chatFeedback.textContent = text
  chatFeedback.className = `chat-feedback${tone ? ` ${tone}` : ''}`
}

function getChatAgents() {
  return state.agents.filter((a) => a.kind === 'chat' && Boolean(a.orcaSessionId))
}

function getSelectedAgent() {
  if (!state.selectedSessionId) return null
  return getChatAgents().find((a) => a.orcaSessionId === state.selectedSessionId) || null
}

function canSendNow() {
  return Boolean(
    !state.sending &&
      !state.targetInvalidated &&
      state.selectedSessionId &&
      getSelectedAgent() !== null
  )
}

function pruneSessionMaps(chatAgents) {
  const validIds = new Set(chatAgents.map((a) => a.orcaSessionId))
  for (const key of state.lastSeenMessageBySession.keys()) {
    if (!validIds.has(key)) state.lastSeenMessageBySession.delete(key)
  }
  for (const key of state.fullReplyBySession.keys()) {
    if (!validIds.has(key)) state.fullReplyBySession.delete(key)
  }
  for (const key of state.readTokenBySession.keys()) {
    if (!validIds.has(key)) state.readTokenBySession.delete(key)
  }
}

function selectChatSession(sessionId) {
  const nextAgent = sessionId
    ? getChatAgents().find((a) => a.orcaSessionId === sessionId) || null
    : null
  if (nextAgent) {
    state.selectedSessionId = nextAgent.orcaSessionId
    state.targetInvalidated = false
    state.lastSeenMessageBySession.set(
      nextAgent.orcaSessionId,
      nextAgent.lastAssistantMessage || ''
    )
    setFeedback('')
    safeSavePrefs({ selectedSessionId: state.selectedSessionId })
  } else {
    state.selectedSessionId = null
    state.targetInvalidated = chatInput.value.trim().length > 0
    if (state.targetInvalidated) {
      setFeedback('Select a valid chat before sending.', 'error')
    }
  }
  setChatPickerOpen(false)
  renderAgentOptions()
  renderPetAndBubble()
  if (state.selectedSessionId) {
    void fetchFullReplyIfSelected(state.selectedSessionId)
  }
  if (nextAgent) {
    chatInput.focus()
  }
}

function setChatPickerOpen(open) {
  state.chatPickerOpen = Boolean(open)
  if (state.chatPickerOpen && state.mascotPickerOpen) {
    void setMascotPickerOpen(false)
  }
  if (!state.chatPickerOpen) {
    chatPopoverEl.classList.add('hidden')
    hoveredZones.delete(chatPopoverEl)
    updateIgnoreMouse()
    return
  }
  renderChatList()
  chatPopoverEl.classList.remove('hidden')
  updateIgnoreMouse()
}

function renderChatList() {
  const chatAgents = getChatAgents()
  chatListEl.innerHTML = ''
  if (chatAgents.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'chat-empty'
    empty.textContent = 'No active Orca chats found'
    chatListEl.appendChild(empty)
    return
  }

  for (const agent of chatAgents) {
    const item = document.createElement('button')
    item.type = 'button'
    item.className = `chat-item${agent.orcaSessionId === state.selectedSessionId ? ' active' : ''}`

    const dot = document.createElement('span')
    dot.className = `status-dot ${agent.state || 'done'}`

    const textWrap = document.createElement('span')
    textWrap.className = 'chat-item-text'

    const titleEl = document.createElement('span')
    titleEl.className = 'chat-item-title'
    titleEl.textContent = agent.title || agent.workspace || 'Chat'

    const subEl = document.createElement('span')
    subEl.className = 'chat-item-sub'
    subEl.textContent = agent.workspace && agent.workspace !== agent.title ? agent.workspace : formatRelativeTime(agent.updatedAt)

    textWrap.appendChild(titleEl)
    textWrap.appendChild(subEl)
    item.appendChild(dot)
    item.appendChild(textWrap)

    item.addEventListener('click', () => {
      selectChatSession(agent.orcaSessionId)
    })

    chatListEl.appendChild(item)
  }
}

function syncChatPickerIndicator() {
  const cur = getSelectedAgent()
  const invalid = state.targetInvalidated || (!cur && chatInput.value.trim().length > 0)
  btnChatPicker.classList.toggle('invalid-target', invalid)
  if (invalid) {
    chatPickerDot.className = 'picker-dot invalid'
    btnChatPicker.title = 'Select a target chat (sending locked)'
  } else if (cur) {
    chatPickerDot.className = `picker-dot ${cur.state || 'done'}`
    const label =
      cur.title && cur.workspace && cur.title !== cur.workspace
        ? `${cur.workspace} · ${cur.title}`
        : cur.title || cur.workspace
    btnChatPicker.title = `Target chat: ${label}`
  } else {
    chatPickerDot.className = 'picker-dot'
    btnChatPicker.title = 'No active Orca chat'
  }
}

function renderAgentOptions() {
  const chatAgents = getChatAgents()
  pruneSessionMaps(chatAgents)

  const prevId = state.selectedSessionId
  const hasDraft = chatInput.value.trim().length > 0

  if (chatAgents.length === 0) {
    // Clear stale session ID so Enter can never send to a vanished chat.
    state.selectedSessionId = null
    state.targetInvalidated = hasDraft
    syncChatPickerIndicator()
    if (state.chatPickerOpen) renderChatList()
    btnSend.disabled = true
    return
  }

  const prevExists = Boolean(prevId && chatAgents.some((a) => a.orcaSessionId === prevId))

  if (hasDraft && (state.targetInvalidated || !prevExists)) {
    // Critical safety: NEVER auto-select or restore a target for an invalidated/targetless draft;
    // targetInvalidated clears only on an explicit valid selection or an empty draft.
    const vanished = Boolean(prevId && !prevExists)
    state.selectedSessionId = null
    state.targetInvalidated = true
    setFeedback(
      vanished
        ? 'Selected chat closed; choose a new target on the left.'
        : 'Choose a target chat on the left before sending.',
      'error'
    )
  } else if (prevExists) {
    if (!hasDraft) {
      state.targetInvalidated = false
    }
  } else {
    // Safe auto-select only when there is no unsent draft waiting for an explicit target.
    state.selectedSessionId = chatAgents[0].orcaSessionId
    state.targetInvalidated = false
  }

  syncChatPickerIndicator()
  if (state.chatPickerOpen) renderChatList()
  btnSend.disabled = !canSendNow()
}

const THEME_LABELS = {
  cozy: 'Cozy',
  scifi: 'Sci-Fi',
  fantasy: 'Fantasy',
  pixel: 'Pixel',
  orca: 'Orca'
}

function getSelectedMascot() {
  if (!state.mascots.length) return null
  if (state.selectedMascotId) {
    const found = state.mascots.find((m) => m.id === state.selectedMascotId)
    if (found) return found
  }
  return state.mascots[0]
}

function preloadMascotStrips(mascot) {
  if (!mascot || mascot.type !== 'spritesheet' || typeof Image !== 'function') return
  for (const cfg of Object.values(mascot.states || {})) {
    if (cfg && cfg.url) {
      const pre = new Image()
      pre.src = cfg.url
    }
  }
}

function stopSheetAnimation() {
  if (state.sheetTimer) {
    clearInterval(state.sheetTimer)
    state.sheetTimer = null
  }
  state.sheetKey = ''
  state.sheetFrame = 0
}

function resolvePetPose(agent) {
  if (isDragging) return 'drag'
  if (Date.now() < state.celebratingUntil) return 'celebrate'
  if (agent?.state === 'working') return 'working'
  if (agent?.state === 'waiting' || agent?.state === 'blocked') return 'waiting'
  return 'idle'
}

function syncPetVisualState(agent) {
  const mascot = getSelectedMascot()
  const pose = resolvePetPose(agent)

  if (mascot && mascot.type === 'spritesheet' && mascot.states) {
    const strip = mascot.states[pose] || mascot.states.idle
    if (strip) {
      petImg.classList.add('hidden')
      petSheet.classList.remove('hidden')
      petSpriteWrap.className = 'pet-sprite-wrap spritesheet-mode'
      const displaySize = getPetDisplaySize()
      const nextKey = `${mascot.id}:${pose}:${strip.url}:${displaySize}`
      if (state.sheetKey !== nextKey) {
        stopSheetAnimation()
        state.sheetKey = nextKey
        state.sheetFrame = 0
        petSheet.style.backgroundImage = `url("${strip.url}")`
        petSheet.style.backgroundSize = `${strip.frames * displaySize}px ${displaySize}px`
        petSheet.style.backgroundPosition = '0px 0px'
        if (strip.frames > 1) {
          const intervalMs = Math.max(40, Math.round(1000 / strip.fps))
          state.sheetTimer = setInterval(() => {
            const sz = getPetDisplaySize()
            state.sheetFrame = (state.sheetFrame + 1) % strip.frames
            petSheet.style.backgroundPosition = `${-state.sheetFrame * sz}px 0px`
          }, intervalMs)
        }
      }
      return
    }
  }

  // Fallback single-image mode (Claudino or static custom asset)
  stopSheetAnimation()
  petSheet.classList.add('hidden')
  petImg.classList.remove('hidden')
  if (mascot?.imageUrl && petImg.src !== mascot.imageUrl) {
    petImg.src = mascot.imageUrl
  }
  const cssPose = pose === 'drag' ? 'idle' : pose
  petSpriteWrap.className = `pet-sprite-wrap state-${cssPose}`
}

function renderMascotGrid() {
  mascotGridEl.innerHTML = ''
  const selected = getSelectedMascot()
  for (const mascot of state.mascots) {
    const card = document.createElement('button')
    card.type = 'button'
    card.className = `mascot-card${selected?.id === mascot.id ? ' active' : ''}`

    const img = document.createElement('img')
    img.className = 'mascot-thumb'
    img.src = mascot.thumbUrl || mascot.imageUrl || ''
    img.alt = mascot.name
    img.draggable = false

    const nameEl = document.createElement('span')
    nameEl.className = 'mascot-name'
    nameEl.textContent = mascot.name

    const themeEl = document.createElement('span')
    themeEl.className = 'mascot-theme'
    themeEl.textContent = THEME_LABELS[mascot.theme] || mascot.theme

    card.appendChild(img)
    card.appendChild(nameEl)
    card.appendChild(themeEl)

    card.addEventListener('click', () => {
      state.selectedMascotId = mascot.id
      preloadMascotStrips(mascot)
      safeSavePrefs({ selectedMascotId: mascot.id })
      setMascotPickerOpen(false)
      triggerPetPop()
      renderPetAndBubble()
    })

    mascotGridEl.appendChild(card)
  }
}

async function setMascotPickerOpen(open) {
  state.mascotPickerOpen = Boolean(open)
  if (state.mascotPickerOpen && state.chatPickerOpen) {
    setChatPickerOpen(false)
  }
  if (!state.mascotPickerOpen) {
    mascotPopoverEl.classList.add('hidden')
    hoveredZones.delete(mascotPopoverEl)
    updateIgnoreMouse()
    return
  }
  if (typeof window.orcaPet.listMascots === 'function') {
    try {
      const fresh = await window.orcaPet.listMascots()
      if (Array.isArray(fresh) && fresh.length > 0) {
        state.mascots = fresh
      }
    } catch {
      // Keep cached mascot list if refresh fails.
    }
  }
  renderMascotGrid()
  mascotPopoverEl.classList.remove('hidden')
  updateIgnoreMouse()
}

function triggerPetPop() {
  const activeEl = petSheet.classList.contains('hidden') ? petImg : petSheet
  activeEl.classList.remove('pop')
  // Force reflow when running in a real browser so rapid toggles replay the animation.
  void activeEl.offsetWidth
  activeEl.classList.add('pop')
}

function setPanelsCollapsed(collapsed, { animate = true, save = true } = {}) {
  state.panelsCollapsed = Boolean(collapsed)
  if (state.panelsCollapsed) {
    setChatPickerOpen(false)
    hoveredZones.delete(bubbleEl)
    hoveredZones.delete(chatboxEl)
    chatInput.blur()
  } else {
    state.bubbleHidden = false
  }
  if (save) {
    safeSavePrefs({ panelsCollapsed: state.panelsCollapsed })
  }
  if (animate) {
    triggerPetPop()
  }
  renderPetAndBubble()
  updateIgnoreMouse()
}

function renderPetAndBubble() {
  const agent = getSelectedAgent()
  const tucked = isPanelsTucked()
  chatboxEl.classList.toggle('collapsed', tucked)
  chatboxEl.classList.toggle('agent-working', agent?.state === 'working')
  chatboxEl.classList.toggle('agent-waiting', agent?.state === 'waiting' || agent?.state === 'blocked')
  if (tucked) {
    hoveredZones.delete(chatboxEl)
  }
  btnSend.disabled = !canSendNow()

  btnTogglePanels.textContent = state.panelsCollapsed ? '💬' : '▾'
  btnTogglePanels.title = state.panelsCollapsed
    ? 'Show bubble & chat'
    : 'Hide bubble & chat into pet'

  syncPetVisualState(agent)

  const shouldHideBubble = tucked || state.bubbleHidden || !agent
  bubbleEl.classList.toggle('collapsed', shouldHideBubble)
  if (shouldHideBubble) {
    hoveredZones.delete(bubbleEl)
    return
  }

  bubbleEl.classList.remove('hidden')
  bubbleEl.classList.toggle('expanded', state.bubbleExpanded)

  const st = agent.state || 'done'
  statusDotEl.className = `status-dot ${st}`
  bubbleTitleEl.textContent = agent.title || agent.workspace || 'Orca'
  bubbleAgeEl.textContent =
    st === 'working'
      ? 'working'
      : st === 'waiting' || st === 'blocked'
        ? 'waiting'
        : formatRelativeTime(agent.updatedAt)

  const cachedFull = state.fullReplyBySession.get(agent.orcaSessionId)
  const rawMessage = cachedFull || agent.lastAssistantMessage || ''
  const pretty = cleanPreviewText(rawMessage)

  if (st === 'working') {
    bubbleBodyEl.textContent = pretty
      ? `⚡ Working...\n\nLatest reply: ${pretty}`
      : '⚡ Agent is preparing a response...'
  } else if (st === 'waiting' || st === 'blocked') {
    bubbleBodyEl.textContent = pretty
      ? `❓ Waiting for reply:\n${pretty}`
      : '❓ Agent is waiting for your reply or approval.'
  } else if (pretty) {
    bubbleBodyEl.textContent = pretty
  } else {
    bubbleBodyEl.textContent = 'No reply yet. Send a message below.'
  }
}

function invalidateFullReply(sessionId) {
  if (!sessionId) return
  state.fullReplyBySession.delete(sessionId)
  // Deleting the unique read token fences any in-flight readAgent() permanently (even across prune/re-add).
  state.readTokenBySession.delete(sessionId)
}

async function fetchFullReplyIfSelected(sessionId) {
  if (!sessionId) return
  const token = Symbol('read')
  state.readTokenBySession.set(sessionId, token)

  try {
    const res = await window.orcaPet.readAgent(sessionId)
    // Drop stale, invalidated, or pruned read responses (Symbol tokens never collide).
    if (state.readTokenBySession.get(sessionId) !== token) return
    if (res && res.text) {
      state.fullReplyBySession.set(sessionId, res.text)
      renderPetAndBubble()
    }
  } catch {
    // Fallback to lastAssistantMessage from listAgents.
  }
}

async function pollAgents() {
  if (state.pollInFlight) {
    state.pollQueued = true
    return
  }
  state.pollInFlight = true
  state.pollQueued = false
  const seq = ++state.pollSeq

  try {
    const agents = await window.orcaPet.listAgents()
    if (seq !== state.pollSeq) return

    const prevAgentsById = new Map(getChatAgents().map((a) => [a.orcaSessionId, a]))

    state.agents = agents
    renderAgentOptions()

    const current = getSelectedAgent()
    const currentSid = current?.orcaSessionId || null

    for (const agent of getChatAgents()) {
      const sid = agent.orcaSessionId
      const prevSnap = prevAgentsById.get(sid)
      const prevMsg = state.lastSeenMessageBySession.has(sid)
        ? state.lastSeenMessageBySession.get(sid)
        : prevSnap
          ? prevSnap.lastAssistantMessage || ''
          : undefined
      const nextMsg = agent.lastAssistantMessage || ''
      const becameDone = prevSnap?.state === 'working' && agent.state === 'done'
      const msgChanged = prevMsg !== undefined && nextMsg !== prevMsg

      state.lastSeenMessageBySession.set(sid, nextMsg)

      if (becameDone || msgChanged) {
        // Invalidate & fence cached full reply immediately (including empty-preview transitions).
        invalidateFullReply(sid)
        if (sid === currentSid && (becameDone || nextMsg !== '')) {
          state.bubbleHidden = false
          state.celebratingUntil = Date.now() + 2100
          if (state.celebrateTimer) clearTimeout(state.celebrateTimer)
          state.celebrateTimer = setTimeout(() => {
            state.celebrateTimer = null
            renderPetAndBubble()
          }, 2150)
          void fetchFullReplyIfSelected(sid)
        }
      }
    }

    renderPetAndBubble()
  } catch (err) {
    if (seq !== state.pollSeq) return
    if (!state.panelsCollapsed) {
      bubbleEl.classList.remove('hidden')
      bubbleEl.classList.remove('collapsed')
    }
    statusDotEl.className = 'status-dot blocked'
    bubbleTitleEl.textContent = 'Orca connection'
    bubbleAgeEl.textContent = ''
    bubbleBodyEl.textContent = `Could not reach Orca: ${err instanceof Error ? err.message : String(err)}`
  } finally {
    if (seq === state.pollSeq) {
      state.pollInFlight = false
      if (state.pollQueued) {
        state.pollQueued = false
        void pollAgents()
      } else {
        scheduleNextPoll()
      }
    }
  }
}

function scheduleNextPoll() {
  if (state.pollTimer) clearTimeout(state.pollTimer)
  const current = getSelectedAgent()
  const delay = current?.state === 'working' || state.sending ? 2200 : 5000
  state.pollTimer = setTimeout(() => {
    void pollAgents()
  }, delay)
}

async function handleSend() {
  const sentText = chatInput.value.trim()
  if (!sentText || state.sending) return
  const target = getSelectedAgent()
  if (!target || !target.orcaSessionId || state.targetInvalidated) {
    state.targetInvalidated = true
    btnSend.disabled = true
    setFeedback('Select a valid chat before sending.', 'error')
    return
  }

  const targetSessionId = target.orcaSessionId
  state.sending = true
  btnSend.disabled = true
  setFeedback('Sending...')

  try {
    await window.orcaPet.sendMessage({
      sessionId: targetSessionId,
      text: sentText,
      steerNow: state.steerNow
    })
    // Only clear input if the user hasn't started typing a newer message while send was in flight.
    if (chatInput.value.trim() === sentText) {
      chatInput.value = ''
      autoResizeInput()
    }
    state.bubbleHidden = false
    setFeedback('Sent to Orca chat ✓', 'ok')
    setTimeout(() => setFeedback(''), 2500)
    if (state.pollTimer) clearTimeout(state.pollTimer)
    state.pollTimer = setTimeout(() => {
      void pollAgents()
    }, 600)
  } catch (err) {
    setFeedback(`Error: ${err instanceof Error ? err.message : String(err)}`, 'error')
  } finally {
    state.sending = false
    btnSend.disabled = !canSendNow()
    renderPetAndBubble()
  }
}

function autoResizeInput() {
  chatInput.style.height = 'auto'
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 76)}px`
}

// Smooth DIP-anchored window dragging with cumulative motion threshold, auto-tuck & full cancellation guards.
let dragOriginX = 0
let dragOriginY = 0
let activePointerId = null

function finishDrag(shouldToggleIfClick, shouldSaveIfDragged) {
  if (!isDragging) return
  const wasTuckedByDrag = dragExceededThreshold && !state.panelsCollapsed
  isDragging = false
  petZoneEl.classList.remove('dragging')
  if (activePointerId !== null) {
    try {
      petZoneEl.releasePointerCapture(activePointerId)
    } catch {
      // Capture may already be lost.
    }
    activePointerId = null
  }

  window.orcaPet.dragEnd(shouldSaveIfDragged && dragExceededThreshold)
  dragExceededThreshold = false
  renderPetAndBubble()
  if (wasTuckedByDrag) {
    triggerPetPop()
  }
  updateIgnoreMouse()
}

petZoneEl.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  e.stopPropagation()
  setContextMenuOpen(!state.contextMenuOpen)
})

petZoneEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('button')) return
  if (state.contextMenuOpen) {
    setContextMenuOpen(false)
  }
  if (state.mascotPickerOpen) {
    void setMascotPickerOpen(false)
  }
  if (state.chatPickerOpen) {
    setChatPickerOpen(false)
  }
  isDragging = true
  dragExceededThreshold = false
  dragOriginX = e.screenX
  dragOriginY = e.screenY
  activePointerId = e.pointerId
  petZoneEl.classList.add('dragging')
  try {
    petZoneEl.setPointerCapture(e.pointerId)
  } catch {
    // Ignore capture error.
  }
  window.orcaPet.dragStart()
  syncPetVisualState(getSelectedAgent())
  updateIgnoreMouse()
})

petZoneEl.addEventListener('pointermove', (e) => {
  if (!isDragging) return
  const totalDist = Math.hypot(e.screenX - dragOriginX, e.screenY - dragOriginY)
  if (!dragExceededThreshold && totalDist > 3) {
    dragExceededThreshold = true
    // Tuck speech bubble & chatbox smoothly into the pet while dragging (just like pressing hide).
    setChatPickerOpen(false)
    hoveredZones.delete(bubbleEl)
    hoveredZones.delete(chatboxEl)
    chatInput.blur()
    renderPetAndBubble()
  }
  if (dragExceededThreshold) {
    window.orcaPet.dragMove()
  }
})

petZoneEl.addEventListener('pointerup', () => {
  finishDrag(false, true)
})

petZoneEl.addEventListener('pointercancel', () => {
  finishDrag(false, true)
})

petZoneEl.addEventListener('lostpointercapture', () => {
  finishDrag(false, true)
})

window.addEventListener('blur', () => {
  if (isDragging) {
    finishDrag(false, true)
  }
  if (state.contextMenuOpen) {
    setContextMenuOpen(false)
  }
  if (state.chatPickerOpen) {
    setChatPickerOpen(false)
  }
  if (state.mascotPickerOpen) {
    void setMascotPickerOpen(false)
  }
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.contextMenuOpen) setContextMenuOpen(false)
    if (state.chatPickerOpen) setChatPickerOpen(false)
    if (state.mascotPickerOpen) void setMascotPickerOpen(false)
  }
})

document.addEventListener('mousedown', (e) => {
  if (
    state.contextMenuOpen &&
    typeof e.target?.closest === 'function' &&
    !e.target.closest('#pet-context-menu')
  ) {
    setContextMenuOpen(false)
  }
})

if (typeof petContextMenuEl.querySelectorAll === 'function') {
  for (const btn of petContextMenuEl.querySelectorAll('[data-theme-choice]')) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      applyUiTheme(btn.dataset.themeChoice, { save: true })
      triggerPetPop()
    })
  }
  for (const btn of petContextMenuEl.querySelectorAll('[data-size-choice]')) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      applyPetSize(btn.dataset.sizeChoice, { save: true })
      triggerPetPop()
    })
  }
}

ctxMenuCloseBtn.addEventListener('click', (e) => {
  e.stopPropagation()
  setContextMenuOpen(false)
})

ctxMascotBtn.addEventListener('click', (e) => {
  e.stopPropagation()
  setContextMenuOpen(false)
  void setMascotPickerOpen(true)
})

ctxChatBtn.addEventListener('click', (e) => {
  e.stopPropagation()
  setContextMenuOpen(false)
  setChatPickerOpen(true)
})

ctxTogglePanelsBtn.addEventListener('click', (e) => {
  e.stopPropagation()
  setContextMenuOpen(false)
  setPanelsCollapsed(!state.panelsCollapsed)
})

ctxCloseBtn.addEventListener('click', (e) => {
  e.stopPropagation()
  window.orcaPet.close()
})

// UI controls
btnChatPicker.addEventListener('click', (e) => {
  e.stopPropagation()
  setChatPickerOpen(!state.chatPickerOpen)
})

btnChatPickerClose.addEventListener('click', (e) => {
  e.stopPropagation()
  setChatPickerOpen(false)
})

btnSteer.addEventListener('click', () => {
  state.steerNow = !state.steerNow
  btnSteer.classList.toggle('active', state.steerNow)
})

chatInput.addEventListener('input', () => {
  autoResizeInput()
  const hasDraft = chatInput.value.trim().length > 0
  if (hasDraft && !getSelectedAgent()) {
    state.targetInvalidated = true
    syncChatPickerIndicator()
    btnSend.disabled = true
  } else if (!hasDraft && state.targetInvalidated) {
    state.targetInvalidated = false
    setFeedback('')
    renderAgentOptions()
    renderPetAndBubble()
  }
})
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void handleSend()
  }
})

btnSend.addEventListener('click', () => {
  void handleSend()
})

btnRefresh.addEventListener('click', () => {
  const cur = getSelectedAgent()
  if (cur?.orcaSessionId) {
    invalidateFullReply(cur.orcaSessionId)
    void fetchFullReplyIfSelected(cur.orcaSessionId)
  }
  void pollAgents()
})

btnBubbleToggle.addEventListener('click', () => {
  state.bubbleExpanded = !state.bubbleExpanded
  if (state.bubbleExpanded) {
    const cur = getSelectedAgent()
    if (cur?.orcaSessionId) void fetchFullReplyIfSelected(cur.orcaSessionId)
  }
  renderPetAndBubble()
})

bubbleBodyEl.addEventListener('click', () => {
  state.bubbleExpanded = !state.bubbleExpanded
  if (state.bubbleExpanded) {
    const cur = getSelectedAgent()
    if (cur?.orcaSessionId) void fetchFullReplyIfSelected(cur.orcaSessionId)
  }
  renderPetAndBubble()
})

btnBubbleHide.addEventListener('click', () => {
  state.bubbleHidden = true
  renderPetAndBubble()
  updateIgnoreMouse()
})

btnMascotPicker.addEventListener('click', (e) => {
  e.stopPropagation()
  void setMascotPickerOpen(!state.mascotPickerOpen)
})

btnMascotClose.addEventListener('click', (e) => {
  e.stopPropagation()
  void setMascotPickerOpen(false)
})

btnTogglePanels.addEventListener('click', (e) => {
  e.stopPropagation()
  setPanelsCollapsed(!state.panelsCollapsed)
})

btnCloseApp.addEventListener('click', (e) => {
  e.stopPropagation()
  window.orcaPet.close()
})

window.orcaPet.onFocusInput(() => {
  if (state.contextMenuOpen) {
    setContextMenuOpen(false)
  }
  if (state.mascotPickerOpen) {
    void setMascotPickerOpen(false)
  }
  if (state.chatPickerOpen) {
    setChatPickerOpen(false)
  }
  if (state.panelsCollapsed) {
    setPanelsCollapsed(false, { animate: true, save: true })
  } else {
    renderPetAndBubble()
  }
  chatInput.focus()
})

async function boot() {
  try {
    const init = await window.orcaPet.init()
    state.selectedSessionId = init.selectedSessionId || null
    state.panelsCollapsed = Boolean(init.panelsCollapsed)
    state.mascots = Array.isArray(init.mascots) ? init.mascots : []
    state.selectedMascotId = init.selectedMascotId || null
    applyUiTheme(init.uiTheme || 'spatial', { save: false })
    applyPetSize(init.petSize || 'm', { save: false })

    const initialMascot = getSelectedMascot()
    if (initialMascot) {
      preloadMascotStrips(initialMascot)
    } else if (init.asset?.imageUrl) {
      petImg.src = init.asset.imageUrl
    } else {
      petImg.alt = '🐋'
    }

    renderPetAndBubble()
    await pollAgents()
    const cur = getSelectedAgent()
    if (cur?.orcaSessionId) {
      void fetchFullReplyIfSelected(cur.orcaSessionId)
    }
  } catch (err) {
    bubbleEl.classList.remove('hidden')
    bubbleEl.classList.remove('collapsed')
    statusDotEl.className = 'status-dot blocked'
    bubbleTitleEl.textContent = 'Startup error'
    bubbleBodyEl.textContent = err instanceof Error ? err.message : String(err)
  }
}

void boot()
