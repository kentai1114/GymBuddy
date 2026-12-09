import { useMemo, useState } from 'react'
import { ChevronDown, Plus, Search } from 'lucide-react'
import type { MuscleGroup } from '@/lib/types'
import { DIFFICULTY_LABELS, EQUIPMENT_LABELS, EXERCISES, MUSCLE_LABELS } from '@/data/exercises'
import { useWorkout } from '@/context/WorkoutContext'
import { canDo } from '@/lib/gear'
import { ExerciseDemo } from '@/components/ExerciseDemo'
import { demoPosterUrl } from '@/lib/demo-videos'

const FILTERS: Array<MuscleGroup | 'all'> = ['all', 'chest', 'back', 'shoulders', 'arms', 'legs', 'core', 'cardio', 'full_body']

/** Pick an exercise to add to a plan: search, filter by muscle, preview, then add. */
export function AddExerciseSheet({
  excludeIds,
  initialMuscle,
  anyGear = false,
  actionLabel = '加入課表',
  onPick,
  onClose,
}: {
  excludeIds: string[]
  initialMuscle?: MuscleGroup
  /** List every move, not only ones the saved equipment allows (for logging past sessions). */
  anyGear?: boolean
  actionLabel?: string
  onPick: (exerciseId: string) => void
  onClose: () => void
}) {
  const { state } = useWorkout()
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>(
    initialMuscle && FILTERS.includes(initialMuscle) ? initialMuscle : 'all',
  )
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const options = useMemo(() => {
    const q = query.trim().toLowerCase()
    return EXERCISES.filter(
      (e) =>
        !excludeIds.includes(e.id) &&
        (anyGear || canDo(e, state.profile.equipment)) &&
        (muscle === 'all' || e.muscle === muscle) &&
        (!q || e.nameZh.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)),
    )
  }, [anyGear, excludeIds, muscle, query, state.profile.equipment])

  return (
    <div className="sheet-root">
      <button type="button" className="sheet-backdrop" onClick={onClose} aria-label="關閉" />
      <section className="sheet-card sheet-card-compact">
        <div className="row space-between" style={{ marginBottom: 10 }}>
          <h3>加動作</h3>
          <button type="button" className="chip" onClick={onClose}>
            取消
          </button>
        </div>
        <label className="add-search">
          <Search size={16} />
          <input
            className="input"
            placeholder="搵動作（中文或英文）"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="add-filters">
          {FILTERS.map((m) => (
            <button
              key={m}
              type="button"
              className={`chip${muscle === m ? ' active' : ''}`}
              onClick={() => setMuscle(m)}
            >
              {m === 'all' ? '全部' : MUSCLE_LABELS[m]}
            </button>
          ))}
        </div>
        <div className="swap-list">
          {options.map((ex) => {
            const open = openId === ex.id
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
                      <span className="swap-tag">{DIFFICULTY_LABELS[ex.difficulty ?? 'intermediate']}</span>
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
                      <Plus size={16} />
                      {actionLabel}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          {!options.length && <p className="muted">搵唔到合適嘅動作，試吓轉部位或者喺「有咩器材」加多啲器材。</p>}
        </div>
      </section>
    </div>
  )
}
