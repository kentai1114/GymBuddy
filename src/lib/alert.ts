/**
 * End-of-rest / end-of-hold signal: two short beeps plus a vibration where supported.
 * Browsers only allow sound after a tap, so primeSound() runs on the set-complete and
 * timer buttons. iPhones ignore vibration, and may stay silent with the ring switch off.
 */
let ctx: AudioContext | null = null

export function primeSound(): void {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* no audio */
  }
}

export function signalDone(): void {
  try {
    navigator.vibrate?.([200, 100, 200])
  } catch {
    /* ignore */
  }
  const audio = ctx
  if (!audio) return
  try {
    for (const offset of [0, 0.28]) {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.type = 'sine'
      osc.frequency.value = 880
      osc.connect(gain)
      gain.connect(audio.destination)
      const t = audio.currentTime + offset
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      osc.start(t)
      osc.stop(t + 0.22)
    }
  } catch {
    /* ignore */
  }
}

/** Keep the screen on while mounted (workout in progress). Re-acquires after the tab comes back. */
export function holdScreenAwake(): () => void {
  let lock: WakeLockSentinel | null = null
  let stopped = false
  const request = async () => {
    if (stopped || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
    try {
      lock = await navigator.wakeLock.request('screen')
    } catch {
      /* not allowed (battery saver, old browser) */
    }
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') void request()
  }
  void request()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    stopped = true
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release().catch(() => {})
  }
}
