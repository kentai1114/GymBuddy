import { copyFileSync, existsSync } from 'node:fs'
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function spaFallback(): Plugin {
  return {
    name: 'spa-fallback-404',
    closeBundle() {
      const index = fileURLToPath(new URL('./dist/index.html', import.meta.url))
      const fallback = fileURLToPath(new URL('./dist/404.html', import.meta.url))
      if (existsSync(index)) copyFileSync(index, fallback)
    },
  }
}

const GATE_ITERATIONS = 310_000

/**
 * The login password comes from GYM_PASSWORD (a GitHub Actions secret, or .env locally).
 * Only a PBKDF2 hash goes into the site; the password itself never does.
 */
function gateConfig(password: string | undefined, isBuild: boolean) {
  if (!password) {
    if (isBuild) {
      throw new Error(
        'GYM_PASSWORD 未設定。GitHub: Settings → Secrets and variables → Actions → New repository secret，名叫 GYM_PASSWORD。本機 build 就寫喺 .env。',
      )
    }
    return null
  }
  if (password.length < 8) {
    throw new Error('GYM_PASSWORD 最少要 8 個字。')
  }
  const salt = `GymBuddy/${process.env.GITHUB_REPOSITORY || 'local'}`
  const hash = pbkdf2Sync(password, salt, GATE_ITERATIONS, 32, 'sha256').toString('base64')
  return { salt, iterations: GATE_ITERATIONS, hash }
}

/**
 * ChatGPT key from OPENAI_API_KEY (GitHub secret, or .env locally), encrypted with the login
 * password so the site's JS only carries ciphertext. AES-256-GCM with a PBKDF2 key from a
 * different salt than the login check, so the public login hash cannot decrypt it.
 */
function llmConfig(apiKey: string | undefined, model: string | undefined, password: string | undefined) {
  const out: {
    model: string
    enc?: { salt: string; iterations: number; iv: string; data: string }
    plainKey?: string
  } = { model: model?.trim() || 'gpt-5.6-luna' }
  const key = apiKey?.trim()
  if (!key) return out
  if (!password) {
    // Dev server without a login password: the key stays on this machine.
    out.plainKey = key
    return out
  }
  const salt = `GymBuddy-llm/${process.env.GITHUB_REPOSITORY || 'local'}`
  const aesKey = pbkdf2Sync(password, salt, GATE_ITERATIONS, 32, 'sha256')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv)
  const data = Buffer.concat([cipher.update(key, 'utf8'), cipher.final(), cipher.getAuthTag()])
  out.enc = { salt, iterations: GATE_ITERATIONS, iv: iv.toString('base64'), data: data.toString('base64') }
  return out
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const password = process.env.GYM_PASSWORD || env.GYM_PASSWORD
  const gate = gateConfig(password, command === 'build')
  const llm = llmConfig(
    process.env.OPENAI_API_KEY || env.OPENAI_API_KEY,
    process.env.OPENAI_MODEL || env.OPENAI_MODEL,
    password,
  )
  return {
    base: process.env.GITHUB_PAGES_BASE || '/',
    plugins: [react(), spaFallback()],
    // OPENAI_* is deliberately not exposed: the key only reaches the site encrypted (see llmConfig).
    envPrefix: ['VITE_'],
    define: {
      __GATE__: JSON.stringify(gate),
      __LLM__: JSON.stringify(llm),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
