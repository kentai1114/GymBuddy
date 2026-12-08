/**
 * Password gate. GitHub Pages only serves static files, so the check and the lockout
 * both run in the browser: they stop casual visitors, not someone who digs into the code.
 */
const ATTEMPTS_KEY = 'gymbuddy-gate-attempts-v1'
const SESSION_KEY = 'gymbuddy-gate-session-v1'

export const MAX_TRIES = 5
const FIRST_LOCK_MS = 15 * 60 * 1000
const MAX_LOCK_MS = 24 * 60 * 60 * 1000
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000

export interface AttemptState {
  /** Wrong tries since the last lock or success. */
  fails: number
  /** How many times the gate has locked in a row; each lock doubles. */
  lockouts: number
  lockedUntil: number
}

export const gateEnabled = (): boolean => __GATE__ != null

function fingerprint(): string {
  return __GATE__ ? __GATE__.hash.slice(0, 16) : ''
}

function readJson<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Partial<T>) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* private mode */
  }
}

export function loadAttempts(): AttemptState {
  const raw = readJson<AttemptState>(ATTEMPTS_KEY)
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
  return { fails: num(raw?.fails), lockouts: num(raw?.lockouts), lockedUntil: num(raw?.lockedUntil) }
}

interface Session {
  v: string
  until: number
  /** ChatGPT key decrypted at login (only when the build carries an encrypted key). */
  llm?: string
}

function currentSession(): Session | null {
  const s = readJson<Session>(SESSION_KEY)
  if (!s || s.v !== fingerprint() || typeof s.until !== 'number' || s.until <= Date.now()) return null
  // A build with an encrypted ChatGPT key needs one fresh login to unlock it.
  if (__LLM__.enc && typeof s.llm !== 'string') return null
  return s as Session
}

export function isUnlocked(): boolean {
  if (!__GATE__) return true
  return currentSession() != null
}

/** ChatGPT key for this device: decrypted at login, or the plain dev key when there is no login. */
export function unlockedLlmKey(): string {
  if (!__GATE__) return __LLM__.plainKey ?? ''
  return currentSession()?.llm ?? ''
}

export function logout(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

async function decryptLlmKey(password: string): Promise<string | undefined> {
  const enc = __LLM__.enc
  if (!enc) return undefined
  const te = new TextEncoder()
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey'])
  const aes = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(enc.salt), iterations: enc.iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(enc.iv) },
    aes,
    fromBase64(enc.data),
  )
  return new TextDecoder().decode(plain)
}

async function matches(password: string): Promise<boolean> {
  if (!__GATE__) return true
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(__GATE__.salt), iterations: __GATE__.iterations },
      key,
      256,
    ),
  )
  const want = fromBase64(__GATE__.hash)
  if (bits.length !== want.length) return false
  let diff = 0
  for (let i = 0; i < bits.length; i += 1) diff |= bits[i] ^ want[i]
  return diff === 0
}

export type TryResult =
  | { ok: true }
  | { ok: false; locked: false; triesLeft: number }
  | { ok: false; locked: true; until: number }

export async function tryPassword(password: string): Promise<TryResult> {
  const now = Date.now()
  const state = loadAttempts()
  if (state.lockedUntil > now) return { ok: false, locked: true, until: state.lockedUntil }

  if (await matches(password)) {
    writeJson(ATTEMPTS_KEY, { fails: 0, lockouts: 0, lockedUntil: 0 })
    const llm = await decryptLlmKey(password).catch(() => undefined)
    writeJson(SESSION_KEY, { v: fingerprint(), until: now + REMEMBER_MS, ...(llm ? { llm } : {}) })
    return { ok: true }
  }

  const fails = state.fails + 1
  if (fails >= MAX_TRIES) {
    const lockouts = state.lockouts + 1
    const until = now + Math.min(FIRST_LOCK_MS * 2 ** (lockouts - 1), MAX_LOCK_MS)
    writeJson(ATTEMPTS_KEY, { fails: 0, lockouts, lockedUntil: until })
    return { ok: false, locked: true, until }
  }
  writeJson(ATTEMPTS_KEY, { ...state, fails, lockedUntil: 0 })
  return { ok: false, locked: false, triesLeft: MAX_TRIES - fails }
}
