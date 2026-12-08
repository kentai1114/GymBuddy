import { unlockedLlmKey } from './gate'

/**
 * ChatGPT key and model come from OPENAI_API_KEY / OPENAI_MODEL at build time (.env locally,
 * GitHub secrets for the site). The key ships encrypted with the login password and is
 * unlocked when you sign in. No key → plans use the local rules.
 */
export type ResolvedLlm =
  | { kind: 'openai'; apiKey: string; model: string; label: string }
  | { kind: 'local'; label: string }

export function resolveLlm(): ResolvedLlm {
  const key = unlockedLlmKey()
  if (!key) return { kind: 'local', label: '本地規則' }
  return { kind: 'openai', apiKey: key, model: __LLM__.model, label: 'ChatGPT' }
}

export function hasLlmConfigured(): boolean {
  return resolveLlm().kind !== 'local'
}

/** Keys pasted in the old settings screen are no longer used; drop them from this browser. */
export function forgetStoredLlmKey(): void {
  try {
    localStorage.removeItem('gymbuddy-llm-settings-v1')
  } catch {
    /* ignore */
  }
}
