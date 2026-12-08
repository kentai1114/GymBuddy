import { useState } from 'react'
import { LogOut, Save, User } from 'lucide-react'
import { AppHeader } from '@/components/Layout'
import { useWorkout } from '@/context/WorkoutContext'
import type { UserProfile } from '@/lib/types'
import { normalizeProfile } from '@/lib/seed'
import { gateEnabled, logout } from '@/lib/gate'

const GOALS: Array<{ id: UserProfile['goal']; label: string }> = [
  { id: 'hypertrophy', label: '增肌' },
  { id: 'strength', label: '力量' },
  { id: 'fat_loss', label: '減脂' },
  { id: 'endurance', label: '耐力' },
]

const EXPERIENCE: Array<{ id: UserProfile['experience']; label: string }> = [
  { id: 'beginner', label: '初階' },
  { id: 'intermediate', label: '中階' },
  { id: 'advanced', label: '高階' },
]

const SPLITS: Array<{ id: UserProfile['preferredSplit']; label: string }> = [
  { id: 'push_pull_legs', label: '推拉腿' },
  { id: 'upper_lower', label: '上下肢' },
  { id: 'full_body', label: '全身' },
  { id: 'bro_split', label: '分化' },
]

const DAYS = [2, 3, 4, 5, 6]

export function SettingsPage() {
  const { state, updateProfile } = useWorkout()
  const [profile, setProfile] = useState<UserProfile>(() => normalizeProfile(state.profile))
  const [savedProfile, setSavedProfile] = useState(false)

  const persistProfile = (next: UserProfile, flash = false) => {
    const saved = normalizeProfile(next)
    setProfile(saved)
    updateProfile(saved)
    if (flash) {
      setSavedProfile(true)
      window.setTimeout(() => setSavedProfile(false), 1600)
    }
  }

  const saveProfile = () => persistProfile(profile, true)

  return (
    <div className="page stack">
      <AppHeader />
      <h1 className="display">設定</h1>

      <section className="panel">
        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          <User size={18} color="var(--accent)" />
          <h3>個人資料</h3>
        </div>

        <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.82rem', lineHeight: 1.45 }}>
          資料存在呢部手機呢個瀏覽器。揀下面選項會即刻存。唔好用無痕模式，關咗就會冇晒。
        </p>

        <label className="field-label">名</label>
        <input
          className="input"
          value={profile.name}
          placeholder="可留空"
          onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
          onBlur={(e) => persistProfile({ ...profile, name: e.target.value })}
        />

        <label className="field-label">體重 (kg)</label>
        <input
          className="input"
          type="number"
          inputMode="decimal"
          min={30}
          step={0.5}
          placeholder="可留空"
          value={profile.bodyWeightKg > 0 ? Math.round(profile.bodyWeightKg * 10) / 10 : ''}
          onChange={(e) =>
            setProfile((p) => ({
              ...p,
              bodyWeightKg: e.target.value === '' ? 0 : Number(e.target.value) || 0,
            }))
          }
          onBlur={(e) =>
            persistProfile({
              ...profile,
              bodyWeightKg: e.target.value === '' ? 0 : Number(e.target.value) || 0,
            })
          }
        />

        <label className="field-label">目標</label>
        <div className="pick-grid model-grid">
          {GOALS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`pick-chip${profile.goal === g.id ? ' active' : ''}`}
              onClick={() => persistProfile({ ...profile, goal: g.id })}
            >
              {g.label}
            </button>
          ))}
        </div>

        <label className="field-label">程度</label>
        <div className="pick-grid duration-grid">
          {EXPERIENCE.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`pick-chip${profile.experience === g.id ? ' active' : ''}`}
              onClick={() => persistProfile({ ...profile, experience: g.id })}
            >
              {g.label}
            </button>
          ))}
        </div>

        <label className="field-label">每週訓練</label>
        <div className="pick-grid">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              className={`pick-chip${profile.daysPerWeek === d ? ' active' : ''}`}
              onClick={() => persistProfile({ ...profile, daysPerWeek: d })}
            >
              {d} 日
            </button>
          ))}
        </div>

        <label className="field-label">訓練分化</label>
        <div className="pick-grid model-grid">
          {SPLITS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`pick-chip${profile.preferredSplit === g.id ? ' active' : ''}`}
              onClick={() => persistProfile({ ...profile, preferredSplit: g.id })}
            >
              {g.label}
            </button>
          ))}
        </div>

        <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={saveProfile}>
          <Save size={16} />
          {savedProfile ? '已儲存' : '儲存個人資料'}
        </button>

        {gateEnabled() && (
          <button
            type="button"
            className="btn btn-ghost btn-block"
            style={{ marginTop: 8 }}
            onClick={() => {
              logout()
              window.dispatchEvent(new Event('gymbuddy-logout'))
            }}
          >
            <LogOut size={16} />
            登出呢部機
          </button>
        )}
      </section>
    </div>
  )
}
