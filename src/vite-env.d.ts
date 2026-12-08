/// <reference types="vite/client" />

/** Login gate settings baked in at build time (null = no login, dev only). */
declare const __GATE__: { salt: string; iterations: number; hash: string } | null

/** ChatGPT settings baked in at build time; the key is encrypted with the login password. */
declare const __LLM__: {
  model: string
  enc?: { salt: string; iterations: number; iv: string; data: string }
  plainKey?: string
}
