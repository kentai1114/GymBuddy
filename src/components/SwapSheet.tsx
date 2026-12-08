import { useState } from 'react'
import { ChevronDown, Repeat } from 'lucide-react'
import { DIFFICULTY_LABELS, EQUIPMENT_LABELS, MUSCLE_LABELS, easierIds, getSwapOptions } from '@/data/exercises'
import { useWorkout } from '@/context/WorkoutContext'
import { ExerciseDemo } from '@/components/ExerciseDemo'
import { demoPosterUrl } from '@/lib/demo-videos'

export function SwapSheet({
  currentId,
  onPick,
  onClose,
}: {
  currentId: string
  onPick: (exerciseId: string) => void
  onClose: () => void
}) {
  const { state } = useWorkout()
  const options = getSwapOptions(currentId, state.profile.equipment)
  const easier = new Set(easierIds(currentId))
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <section className="panel swap-sheet">
      <div className="row space-between" style={{ marginBottom: 10 }}>
        <h3>換動作</h3>
        <button type="button" className="chip" onClick={onClose}>
          取消
        </button>
      </div>
      <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.85rem' }}>
        撳一下睇示範同做法，啱就撳「換做呢個」。上面係較易嘅替代，只列你有器材做到嘅動作。
      </p>
      <div className="swap-list">
        {options.map((ex) => {
          const open = openId === ex.id
          const tag = easier.has(ex.id) ? '較易替代' : DIFFICULTY_LABELS[ex.difficulty ?? 'intermediate']
          return (
            <div key={ex.id} className={`swap-item${open ? ' open' : ''}`}>
              <button
                type="button"
                className="swap-item-head"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : ex.id)}
              >
                <img
                  className="swap-thumb"
                  src={demoPosterUrl(ex.id)}
                  alt=""
                  loading="lazy"
                  onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
                />
                <span className="swap-item-copy">
                  <strong>{ex.nameZh}</strong>
                  <span className="muted">
                    <span className={easier.has(ex.id) ? 'swap-tag easy' : 'swap-tag'}>{tag}</span>
                    {MUSCLE_LABELS[ex.muscle]} · {EQUIPMENT_LABELS[ex.equipment]}
                  </span>
                </span>
                <ChevronDown size={16} className={`chevron${open ? ' open' : ''}`} />
              </button>
              {open && (
                <div className="swap-preview">
                  <ExerciseDemo exerciseId={ex.id} size="wide" />
                  <ol className="howto-steps">
                    {ex.instructions.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <button type="button" className="btn btn-primary btn-block" onClick={() => onPick(ex.id)}>
                    <Repeat size={16} />
                    換做呢個
                  </button>
                </div>
              )}
            </div>
          )
        })}
        {!options.length && <p className="muted">你而家揀嘅器材冇其他同部位動作，可以喺「有咩器材」加多啲。</p>}
      </div>
    </section>
  )
}
