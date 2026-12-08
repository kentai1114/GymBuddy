import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { FEEL_OPTIONS, RECOVERY_MUSCLES, STATUS_LABEL } from '@/lib/recovery'
import { useWorkout } from '@/context/WorkoutContext'
import type { RecoveryMuscle } from '@/lib/types'

/** Per-muscle recovery bars; tap a muscle to say how it actually feels. */
export function RecoveryStrip() {
  const { recovery, adjustRecovery } = useWorkout()
  const [open, setOpen] = useState<RecoveryMuscle | null>(null)

  return (
    <section className="panel recovery-panel">
      <div className="row space-between" style={{ marginBottom: 12 }}>
        <h3>肌肉恢復</h3>
        <span className="muted" style={{ fontSize: '0.8rem' }}>
          撳一下按感覺調
        </span>
      </div>
      <div className="recovery-list">
        {RECOVERY_MUSCLES.map((m) => {
          const item = recovery[m]
          const isOpen = open === m
          return (
            <div key={m} className="recovery-item">
              <button
                type="button"
                className={`recovery-row ${item.status}`}
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : m)}
              >
                <span>{item.label}</span>
                <div className="recovery-bar" aria-hidden>
                  <i style={{ width: `${item.percent}%` }} />
                </div>
                <em>
                  {item.percent}%{item.adjusted ? ' · 手動' : ''}
                </em>
              </button>
              {isOpen && (
                <div className="recovery-adjust">
                  <p className="muted">
                    {item.label}而家{STATUS_LABEL[item.status]}。你覺得點？之後會由你揀嘅數繼續計恢復。
                  </p>
                  <div className="recovery-feel">
                    {FEEL_OPTIONS.map((f) => (
                      <button
                        key={f.label}
                        type="button"
                        className="chip"
                        onClick={() => {
                          adjustRecovery(m, f.percent)
                          setOpen(null)
                        }}
                      >
                        {f.label} {f.percent}%
                      </button>
                    ))}
                    {item.adjusted && (
                      <button
                        type="button"
                        className="chip"
                        onClick={() => {
                          adjustRecovery(m, null)
                          setOpen(null)
                        }}
                      >
                        <RotateCcw size={12} />
                        用返自動計
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
