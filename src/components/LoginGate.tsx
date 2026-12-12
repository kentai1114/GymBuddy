import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { MAX_TRIES, gateEnabled, isUnlocked, loadAttempts, tryPassword } from '@/lib/gate'
import { BrandMark } from './Layout'

function formatWait(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h) return `${h} 小時 ${m} 分`
  return `${m}:${String(s).padStart(2, '0')}`
}

export function LoginGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(() => !gateEnabled() || isUnlocked())
  const [password, setPassword] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [lockedUntil, setLockedUntil] = useState(() => loadAttempts().lockedUntil)
  const [triesLeft, setTriesLeft] = useState(() => MAX_TRIES - loadAttempts().fails)
  const [now, setNow] = useState(() => Date.now())

  const locked = lockedUntil > now

  useEffect(() => {
    if (!locked) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [locked])

  useEffect(() => {
    const onStorage = () => setUnlocked(!gateEnabled() || isUnlocked())
    window.addEventListener('storage', onStorage)
    window.addEventListener('gymbuddy-logout', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('gymbuddy-logout', onStorage)
    }
  }, [])

  if (unlocked) return <>{children}</>

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password || checking || locked) return
    setChecking(true)
    setError('')
    try {
      const result = await tryPassword(password)
      if (result.ok) {
        setUnlocked(true)
        return
      }
      setPassword('')
      if (result.locked) {
        setLockedUntil(result.until)
        setNow(Date.now())
        setTriesLeft(MAX_TRIES)
        setError('')
      } else {
        setTriesLeft(result.triesLeft)
        setError(`密碼唔啱，仲有 ${result.triesLeft} 次機會。`)
      }
    } catch {
      setError('呢個瀏覽器驗證唔到密碼，請用 https 網址打開。')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="gate">
      <form className="gate-card" onSubmit={submit}>
        <BrandMark />
        <span className="gate-icon">
          <Lock size={22} />
        </span>
        <h1 className="display">輸入密碼</h1>
        {locked ? (
          <p className="gate-msg danger">
            試錯太多次，已經鎖住。{formatWait(lockedUntil - now)} 之後再試。
          </p>
        ) : (
          <p className="gate-msg">
            {error || (triesLeft < MAX_TRIES ? `仲有 ${triesLeft} 次機會。` : `錯 ${MAX_TRIES} 次會鎖住一段時間。`)}
          </p>
        )}
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          autoFocus
          placeholder="密碼"
          value={password}
          disabled={locked || checking}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-block display-btn" disabled={locked || checking || !password}>
          {checking ? <Loader2 size={18} className="spin" /> : null}
          {checking ? '檢查緊' : '入去'}
        </button>
      </form>
    </div>
  )
}
