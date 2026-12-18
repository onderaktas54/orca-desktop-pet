'use strict'

const { execFile } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function resolveOrcaExecutable() {
  const candidates = [
    process.env.ORCA_CLI_COMMAND,
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Programs', 'orca', 'resources', 'bin', 'orca.exe')
      : null,
    'orca.exe',
    'orca'
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (candidate === 'orca.exe' || candidate === 'orca') return candidate
    try {
      if (fs.existsSync(candidate)) return candidate
    } catch {
      // Try next candidate.
    }
  }
  return 'orca.exe'
}

function runOrcaJson(args, timeoutMs = 20000) {
  const exe = resolveOrcaExecutable()
  return new Promise((resolve, reject) => {
    execFile(
      exe,
      args,
      {
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env }
      },
      (err, stdout, stderr) => {
        const raw = (stdout || '').trim()
        if (raw) {
          try {
            const parsed = JSON.parse(raw)
            if (!err && parsed && parsed.ok === true) {
              resolve(parsed)
              return
            }
            const msg =
              parsed?.error?.message ||
              parsed?.error?.code ||
              (err ? err.message : 'Orca command failed.')
            reject(new Error(msg))
            return
          } catch {
            // Fall through to error reporting below when stdout is not valid JSON.
          }
        }
        const detail = (stderr || raw || (err ? err.message : '') || 'Orca returned an empty or invalid response.').trim()
        reject(new Error(detail))
      }
    )
  })
}

function formatSessionArg(sessionId) {
  if (!sessionId) return ''
  return sessionId.startsWith('orca_session_id:') ? sessionId : `orca_session_id:${sessionId}`
}

async function listAgents() {
  const data = await runOrcaJson(['agent', 'list', '--json'], 15000)
  const agents = Array.isArray(data?.result?.agents) ? data.result.agents : []
  const sorted = [...agents].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  return sorted.map((a) => ({
    orcaSessionId: a.orcaSessionId || null,
    kind: a.kind || 'chat',
    agent: a.agent || 'agent',
    state: a.state || 'done',
    workspace: a.workspace || a.repo || 'Orca',
    title: a.title || a.workspace || a.agent || 'Chat',
    lastAssistantMessage: a.lastAssistantMessage || '',
    updatedAt: a.updatedAt || 0
  }))
}

function extractLastAssistantText(readResult) {
  if (!readResult) return ''
  const entries = Array.isArray(readResult.entries)
    ? readResult.entries
    : Array.isArray(readResult.messages)
      ? readResult.messages
      : Array.isArray(readResult.turns)
        ? readResult.turns
        : []

  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]
    if (!entry || typeof entry !== 'object') continue
    const role = String(entry.role || entry.kind || entry.speaker || '').toLowerCase()
    if (role && role !== 'assistant' && role !== 'agent' && role !== 'model') continue
    const text =
      (typeof entry.text === 'string' && entry.text) ||
      (typeof entry.content === 'string' && entry.content) ||
      (typeof entry.message === 'string' && entry.message) ||
      ''
    if (text.trim()) return text.trim()
  }
  if (typeof readResult.lastAssistantMessage === 'string') {
    return readResult.lastAssistantMessage.trim()
  }
  return ''
}

async function readAgentLatest(sessionId) {
  const idArg = formatSessionArg(sessionId)
  if (!idArg) return { text: '', state: null }
  const data = await runOrcaJson(['agent', 'read', `--id=${idArg}`, '--limit=8', '--json'], 15000)
  const result = data?.result || {}
  return {
    state: result.state || null,
    text: extractLastAssistantText(result)
  }
}

async function sendToAgent(sessionId, text, options = {}) {
  const idArg = formatSessionArg(sessionId)
  if (!idArg) throw new Error('No target chat selected.')
  const trimmed = String(text || '').trim()
  if (!trimmed) throw new Error('Cannot send an empty message.')

  // Use `--flag=value` so user text starting with `--` (e.g. `--help`) is never parsed as a flag.
  const args = ['agent', 'send', `--id=${idArg}`, `--text=${trimmed}`, '--json']
  if (options.steerNow) args.push('--now')

  const data = await runOrcaJson(args, 25000)
  const result = data?.result
  if (result && typeof result === 'object' && result.status === 'refused') {
    throw new Error(result.message || result.code || 'Orca refused the message.')
  }
  const receipt = result && typeof result === 'object' ? result.receipt : null
  const accepted =
    Boolean(result && typeof result === 'object' && result.status === 'accepted') &&
    Boolean(
      receipt &&
        typeof receipt === 'object' &&
        typeof receipt.requestId === 'string' &&
        receipt.requestId.trim().length > 0
    )
  if (!accepted) {
    throw new Error('Orca did not return an accepted send receipt.')
  }
  return result
}

module.exports = {
  resolveOrcaExecutable,
  listAgents,
  readAgentLatest,
  sendToAgent
}
