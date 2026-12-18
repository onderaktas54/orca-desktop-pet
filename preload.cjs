'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('orcaPet', {
  init: () => ipcRenderer.invoke('pet:init'),
  listMascots: () => ipcRenderer.invoke('pet:list-mascots'),
  savePrefs: (patch) => ipcRenderer.invoke('pet:save-prefs', patch),
  setIgnoreMouse: (ignore) => ipcRenderer.send('pet:set-ignore-mouse', ignore),
  dragStart: () => ipcRenderer.send('pet:drag-start'),
  dragMove: () => ipcRenderer.send('pet:drag-move'),
  dragEnd: (shouldSave) => ipcRenderer.send('pet:drag-end', Boolean(shouldSave)),
  close: () => ipcRenderer.send('pet:close'),
  listAgents: () => ipcRenderer.invoke('orca:list-agents'),
  readAgent: (sessionId) => ipcRenderer.invoke('orca:read-agent', sessionId),
  sendMessage: (payload) => ipcRenderer.invoke('orca:send', payload),
  onFocusInput: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('pet:focus-input', handler)
    return () => ipcRenderer.removeListener('pet:focus-input', handler)
  }
})
