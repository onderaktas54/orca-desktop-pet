'use strict'

const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { listAgents, readAgentLatest, sendToAgent } = require('./orca-bridge.cjs')

const WINDOW_WIDTH = 340
const WINDOW_HEIGHT = 468
// Fixed slot of the hero pet sprite inside the 3-row spatial grid (accommodates S..XL up to 192px).
const PET_SLOT = { left: 74, right: 266, top: 148, bottom: 340 }
const STATE_FILE = path.join(__dirname, 'pet-state.json')

// Single instance lock so double-clicking the launcher focuses the existing pet.
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let mainWindow = null
let dragAnchor = null

function loadSavedState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
    }
  } catch {
    // Ignore corrupt state file.
  }
  return {}
}

function saveStatePatch(patch) {
  try {
    const current = loadSavedState()
    fs.writeFileSync(STATE_FILE, JSON.stringify({ ...current, ...patch }, null, 2), 'utf8')
  } catch {
    // Ignore write failures.
  }
}

function clampToDisplayWorkArea(x, y, anchorPoint = null) {
  const display = anchorPoint
    ? screen.getDisplayNearestPoint(anchorPoint)
    : screen.getDisplayMatching({
        x: Math.round(x),
        y: Math.round(y),
        width: WINDOW_WIDTH,
        height: WINDOW_HEIGHT
      })
  const workArea = display.workArea
  // Clamp by the visible pet slot so the user can freely drag the pet all the way to the top,
  // bottom, left, or right edge of any monitor without hitting invisible transparent padding.
  const minX = workArea.x - PET_SLOT.left + 8
  const maxX = Math.max(minX, workArea.x + workArea.width - PET_SLOT.right - 8)
  const minY = workArea.y - PET_SLOT.top + 8
  const maxY = Math.max(minY, workArea.y + workArea.height - PET_SLOT.bottom - 8)
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, x))),
    y: Math.round(Math.max(minY, Math.min(maxY, y)))
  }
}

function setLockedWindowPosition(x, y) {
  if (!mainWindow) return
  // Use setBounds with fixed width/height instead of setPosition to prevent the Windows
  // fractional-DPI bug where frameless windows grow +1px on every drag frame.
  mainWindow.setBounds({
    x: Math.round(x),
    y: Math.round(y),
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT
  })
}

function resolveInitialPosition() {
  const saved = loadSavedState()
  if (
    typeof saved.x === 'number' &&
    Number.isFinite(saved.x) &&
    typeof saved.y === 'number' &&
    Number.isFinite(saved.y)
  ) {
    return clampToDisplayWorkArea(saved.x, saved.y)
  }
  // Default: bottom-right corner above the primary Windows taskbar.
  const workArea = screen.getPrimaryDisplay().workArea
  return clampToDisplayWorkArea(
    workArea.x + workArea.width - WINDOW_WIDTH - 20,
    workArea.y + workArea.height - WINDOW_HEIGHT - 12
  )
}

function toFileUrl(filePath) {
  return `file:///${filePath.replace(/\\/g, '/')}`
}

function discoverMascots() {
  const mascots = []
  const assetsDir = path.join(__dirname, 'assets')

  // 1. Scan 3D animated spritesheet mascots produced under assets/pets/<slug>/manifest.json
  const petsRoot = path.join(assetsDir, 'pets')
  const themeOrder = { cozy: 0, scifi: 1, fantasy: 2, pixel: 3, orca: 4 }
  if (fs.existsSync(petsRoot)) {
    let entries = []
    try {
      entries = fs.readdirSync(petsRoot, { withFileTypes: true })
    } catch {
      entries = []
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const petDir = path.join(petsRoot, entry.name)
      const manifestPath = path.join(petDir, 'manifest.json')
      if (!fs.existsSync(manifestPath)) continue
      try {
        const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
        const states = {}
        const rawStates = raw && typeof raw.states === 'object' ? raw.states : {}
        for (const key of ['idle', 'working', 'waiting', 'celebrate', 'drag']) {
          const cfg = rawStates[key]
          if (!cfg || typeof cfg.file !== 'string') continue
          const filePath = path.join(petDir, cfg.file)
          if (!fs.existsSync(filePath)) continue
          states[key] = {
            url: toFileUrl(filePath),
            frames: Math.max(1, Number(cfg.frames) || 1),
            fps: Math.max(1, Number(cfg.fps) || 8)
          }
        }
        if (!states.idle) continue
        const thumbFile = raw.thumb ? path.join(petDir, raw.thumb) : null
        const thumbUrl =
          thumbFile && fs.existsSync(thumbFile) ? toFileUrl(thumbFile) : states.idle.url
        mascots.push({
          id: String(raw.id || entry.name),
          name: String(raw.name || entry.name),
          theme: String(raw.theme || 'custom'),
          type: 'spritesheet',
          frameWidth: Math.max(32, Number(raw.frameWidth) || 192),
          frameHeight: Math.max(32, Number(raw.frameHeight) || 192),
          thumbUrl,
          states
        })
      } catch {
        // Ignore incomplete or invalid manifest while worker is still writing.
      }
    }
  }

  mascots.sort((a, b) => {
    const ta = themeOrder[a.theme] ?? 99
    const tb = themeOrder[b.theme] ?? 99
    if (ta !== tb) return ta - tb
    return a.name.localeCompare(b.name)
  })

  // 2. Keep default Orca Claudino sprite available as an option/fallback
  const fallback = detectCustomPetAsset()
  if (fallback.imageUrl) {
    mascots.push({
      id: 'claudino',
      name: 'Claudino',
      theme: 'orca',
      type: 'image',
      imageUrl: fallback.imageUrl,
      thumbUrl: fallback.imageUrl
    })
  }

  return mascots
}

function detectCustomPetAsset() {
  const assetsDir = path.join(__dirname, 'assets')
  const manifestPath = path.join(assetsDir, 'pet.json')
  let manifest = null
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    } catch {
      manifest = null
    }
  }
  const preferredSheet = manifest?.spritesheetPath
    ? path.join(assetsDir, manifest.spritesheetPath)
    : null
  const candidates = [
    preferredSheet,
    path.join(assetsDir, 'spritesheet.webp'),
    path.join(assetsDir, 'spritesheet.png'),
    path.join(assetsDir, 'pet.webp'),
    path.join(assetsDir, 'pet.png'),
    path.join(assetsDir, 'pet.gif')
  ].filter(Boolean)

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      return {
        imageUrl: `file:///${file.replace(/\\/g, '/')}`,
        manifest
      }
    }
  }
  return { imageUrl: null, manifest: null }
}

function createWindow() {
  const { x, y } = resolveInitialPosition()
  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_WIDTH,
    maxWidth: WINDOW_WIDTH,
    minHeight: WINDOW_HEIGHT,
    maxHeight: WINDOW_HEIGHT,
    x,
    y,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    hasShadow: false,
    skipTaskbar: false,
    show: false,
    title: 'Orca Desktop Pet',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.setAlwaysOnTop(true, 'screen-saver')
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // Empty transparent background clicks pass right through to desktop/browser/games!
  mainWindow.setIgnoreMouseEvents(true, { forward: true })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    dragAnchor = null
    mainWindow = null
  })

  mainWindow.loadFile(path.join(__dirname, 'index.html')).catch((err) => {
    console.error('[orca-desktop-pet] Failed to load index.html:', err)
    app.quit()
  })
}

app.on('second-instance', () => {
  if (mainWindow) {
    mainWindow.show()
    mainWindow.focus()
    mainWindow.webContents.send('pet:focus-input')
  }
})

app.whenReady().then(() => {
  createWindow()

  // Global hotkey Ctrl+Shift+O focuses the floating pet chatbox from anywhere on Windows!
  try {
    const registered = globalShortcut.register('CommandOrControl+Shift+O', () => {
      if (!mainWindow) return
      mainWindow.show()
      mainWindow.focus()
      mainWindow.webContents.send('pet:focus-input')
    })
    if (!registered) {
      console.warn('[orca-desktop-pet] Global shortcut Ctrl+Shift+O is already in use.')
    }
  } catch (err) {
    console.warn('[orca-desktop-pet] Could not register global shortcut:', err)
  }
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

app.on('window-all-closed', () => {
  app.quit()
})

// IPC handlers
ipcMain.on('pet:set-ignore-mouse', (_event, ignore) => {
  if (!mainWindow) return
  mainWindow.setIgnoreMouseEvents(Boolean(ignore), { forward: true })
})

// Anchor drag in Electron screen DIP coordinates and lock bounds to prevent Windows DPI growth.
ipcMain.on('pet:drag-start', () => {
  if (!mainWindow) return
  const cursor = screen.getCursorScreenPoint()
  const bounds = mainWindow.getBounds()
  dragAnchor = { cursorX: cursor.x, cursorY: cursor.y, winX: bounds.x, winY: bounds.y }
})

ipcMain.on('pet:drag-move', () => {
  if (!mainWindow || !dragAnchor) return
  const cursor = screen.getCursorScreenPoint()
  const rawX = dragAnchor.winX + (cursor.x - dragAnchor.cursorX)
  const rawY = dragAnchor.winY + (cursor.y - dragAnchor.cursorY)
  const clamped = clampToDisplayWorkArea(rawX, rawY, cursor)
  setLockedWindowPosition(clamped.x, clamped.y)
})

ipcMain.on('pet:drag-end', (_event, shouldSave) => {
  dragAnchor = null
  if (!mainWindow || !shouldSave) return
  const bounds = mainWindow.getBounds()
  const clamped = clampToDisplayWorkArea(bounds.x, bounds.y)
  setLockedWindowPosition(clamped.x, clamped.y)
  saveStatePatch({ x: clamped.x, y: clamped.y })
})

ipcMain.on('pet:close', () => {
  app.quit()
})

const VALID_UI_THEMES = new Set([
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
const VALID_PET_SIZES = new Set(['s', 'm', 'l', 'xl'])

ipcMain.handle('pet:init', () => {
  const saved = loadSavedState()
  const asset = detectCustomPetAsset()
  const mascots = discoverMascots()
  return {
    selectedSessionId: saved.selectedSessionId || null,
    selectedMascotId: saved.selectedMascotId || null,
    uiTheme: VALID_UI_THEMES.has(saved.uiTheme) ? saved.uiTheme : 'spatial',
    petSize: VALID_PET_SIZES.has(saved.petSize) ? saved.petSize : 'm',
    panelsCollapsed:
      typeof saved.panelsCollapsed === 'boolean'
        ? saved.panelsCollapsed
        : saved.chatOpen === false,
    mascots,
    asset
  }
})

ipcMain.handle('pet:list-mascots', () => {
  return discoverMascots()
})

ipcMain.handle('pet:save-prefs', (_event, patch) => {
  saveStatePatch(patch || {})
  return { ok: true }
})

ipcMain.handle('orca:list-agents', async () => {
  return listAgents()
})

ipcMain.handle('orca:read-agent', async (_event, sessionId) => {
  return readAgentLatest(sessionId)
})

ipcMain.handle('orca:send', async (_event, { sessionId, text, steerNow }) => {
  return sendToAgent(sessionId, text, { steerNow })
})
