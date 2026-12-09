import { Loader2, Sparkles } from 'lucide-react'
import type { Gear, MuscleGroup } from '@/lib/types'
import { DURATION_OPTIONS, MUSCLE_LABELS, PICKABLE_MUSCLES } from '@/data/exercises'
import { ALL_GEAR, GEAR_OPTIONS } from '@/lib/gear'
import { RECOVERY_MUSCLES, type RecoveryMap } from '@/lib/recovery'

export function SuggestForm({
  focus,
  minutes,
  gear,
  recovery,
  loading,
  onToggleMuscle,
  onMinutes,
  onGear,
  onSuggest,
  onAuto,
}: {
  focus: MuscleGroup[]
  minutes: number
  gear: Gear[]
  recovery?: RecoveryMap
  loading: boolean
  onToggleMuscle: (muscle: MuscleGroup) => void
  onMinutes: (value: number) => void
  onGear: (gear: Gear[]) => void
  onSuggest: () => void
  onAuto: () => void
}) {
  return (
    <div className="stack">
      <section className="up-next-head">
        <h1 className="display">今日練咩</h1>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          揀部位同時間，跟住就有一套可以跟示範做嘅課表。
        </p>
      </section>

      <section className="panel">
        <h3 className="section-title">目標肌群</h3>
        <div className={`pick-grid muscle-grid${recovery ? ' with-pct' : ''}`}>
          {PICKABLE_MUSCLES.map((muscle) => {
            const r =
              recovery && (RECOVERY_MUSCLES as string[]).includes(muscle)
                ? recovery[muscle as keyof RecoveryMap]
                : undefined
            return (
              <button
                key={muscle}
                type="button"
                className={`pick-chip${focus.includes(muscle) ? ' active' : ''}`}
                onClick={() => onToggleMuscle(muscle)}
              >
                {MUSCLE_LABELS[muscle]}
                {r && <span className={`chip-pct ${r.status}`}>{r.percent}%</span>}
              </button>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <h3 className="section-title">時長</h3>
        <div className="pick-grid duration-grid">
          {DURATION_OPTIONS.map((opt) => (
            <button
              key={opt.minutes}
              type="button"
              className={`pick-chip${minutes === opt.minutes ? ' active' : ''}`}
              onClick={() => onMinutes(opt.minutes)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="row space-between">
          <h3 className="section-title" style={{ margin: 0 }}>有咩器材</h3>
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className={`chip${gear.length === ALL_GEAR.length ? ' active' : ''}`}
              onClick={() => onGear([...ALL_GEAR])}
            >
              健身室全套
            </button>
            <button
              type="button"
              className={`chip${gear.length === 0 ? ' active' : ''}`}
              onClick={() => onGear([])}
            >
              只做徒手
            </button>
          </div>
        </div>
        <p className="muted gear-hint">徒手動作一定有。只會排你剔咗嘅器材做到嘅動作，會記住。</p>
        <div className="pick-grid gear-grid">
          {GEAR_OPTIONS.map((g) => {
            const on = gear.includes(g.id)
            return (
              <button
                key={g.id}
                type="button"
                title={g.hint}
                aria-pressed={on}
                className={`pick-chip${on ? ' active' : ''}`}
                onClick={() =>
                  onGear(on ? gear.filter((x) => x !== g.id) : ALL_GEAR.filter((x) => x === g.id || gear.includes(x)))
                }
              >
                {g.label}
              </button>
            )
          })}
        </div>
      </section>

      <div className="sticky-cta">
        <button
          type="button"
          className="btn btn-primary btn-block display-btn"
          disabled={loading || focus.length === 0}
          onClick={onSuggest}
        >
          {loading ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}
          {loading ? '排緊課表' : '產生課表'}
        </button>
        <button type="button" className="btn btn-ghost btn-block" disabled={loading} onClick={onAuto}>
          唔知練咩，你幫我揀
        </button>
      </div>
    </div>
  )
}
