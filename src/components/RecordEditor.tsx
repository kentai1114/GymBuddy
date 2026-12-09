import { useMemo, useState } from 'react'
import { addMinutes, endOfDay, format, isAfter, parse, parseISO, subMinutes } from 'date-fns'
import { Plus, Trash2 } from 'lucide-react'
import type { MuscleGroup, PlannedExercise, WorkoutSession } from '@/lib/types'
import { MUSCLE_LABELS, PICKABLE_MUSCLES, getExercise } from '@/data/exercises'
import { useWorkout } from '@/context/WorkoutContext'
import { buildPlannedExercises } from '@/lib/ai-suggest'
import { estimateKcal, sessionMinutes } from '@/lib/stats'
import { localDateKey, muscleLabel, uid } from '@/lib/utils'
import { SetsTable } from '@/components/SetsTable'
import { AddExerciseSheet } from '@/components/AddExerciseSheet'

/** Sets of a saved record, turned back into editable targets. */
function toDraft(session: WorkoutSession): PlannedExercise[] {
  return session.exercises
    .map((pe) => ({
      ...pe,
      sets: pe.sets
        .filter((set) => set.completed)
        .map((set) => ({
          ...set,
          targetReps: set.actualReps ?? set.targetReps,
          targetWeight: set.actualWeight ?? set.targetWeight,
          targetDurationSec: set.actualDurationSec ?? set.targetDurationSec,
          completed: false,
        })),
    }))
    .filter((pe) => pe.sets.length > 0)
}

function startTime(session?: WorkoutSession): string {
  const iso = session?.startedAt ?? session?.completedAt
  if (iso) return format(parseISO(iso), 'HH:mm')
  return '18:00'
}

/**
 * Log a session after the fact, or fix one already saved: date, time, length,
 * muscles and the moves with their sets. Saved sets count as done.
 */
export function RecordEditor({
  initial,
  day,
  onClose,
}: {
  /** The record to edit; leave out to add a new one. */
  initial?: WorkoutSession
  /** Day to log on when adding. */
  day: Date
  onClose: () => void
}) {
  const { state, saveRecord } = useWorkout()
  const today = localDateKey()
  const [dateKey, setDateKey] = useState(() => initial?.date ?? localDateKey(day))
  const [time, setTime] = useState(() => {
    if (initial) return startTime(initial)
    // Today: assume it just ended; earlier days: an evening session.
    return localDateKey(day) === today ? format(subMinutes(new Date(), 60), 'HH:mm') : '18:00'
  })
  const [minutes, setMinutes] = useState<number | undefined>(() => (initial ? sessionMinutes(initial) : 60))
  const [focus, setFocus] = useState<MuscleGroup[]>(() => initial?.focus ?? [])
  const [exercises, setExercises] = useState<PlannedExercise[]>(() => (initial ? toDraft(initial) : []))
  const [adding, setAdding] = useState(false)

  const derivedFocus = useMemo(() => {
    if (focus.length) return focus
    const seen = new Set<MuscleGroup>()
    for (const pe of exercises) {
      const m = getExercise(pe.exerciseId)?.muscle
      if (m) seen.add(m)
    }
    return [...seen]
  }, [focus, exercises])

  const future = dateKey > today
  const canSave =
    Boolean(dateKey) && !future && Boolean(time) && (minutes ?? 0) > 0 && (derivedFocus.length > 0 || exercises.length > 0)

  const patchExercise = (peId: string, fn: (pe: PlannedExercise) => PlannedExercise) =>
    setExercises((prev) => prev.map((pe) => (pe.id === peId ? fn(pe) : pe)))

  const save = () => {
    if (!canSave || !minutes) return
    const start = parse(`${dateKey} ${time}`, 'yyyy-MM-dd HH:mm', new Date())
    if (Number.isNaN(start.getTime())) return
    // Keep the record on its own day even if it ran past midnight.
    let end = addMinutes(start, minutes)
    if (isAfter(end, endOfDay(start))) end = endOfDay(start)
    const done = exercises.map((pe) => ({
      ...pe,
      sets: pe.sets.map((set) => ({
        ...set,
        completed: true,
        actualReps: set.targetReps,
        actualWeight: set.targetWeight,
        actualDurationSec: set.targetDurationSec,
      })),
    }))
    const session: WorkoutSession = {
      ...(initial ?? {}),
      id: initial?.id ?? uid('ws'),
      date: dateKey,
      title: muscleLabel(derivedFocus) || initial?.title || '訓練',
      focus: derivedFocus,
      goal: initial?.goal ?? '手動補返嘅紀錄',
      estimatedMinutes: minutes,
      actualMinutes: minutes,
      startedAt: start.toISOString(),
      completedAt: end.toISOString(),
      exercises: done,
      status: 'completed',
      source: initial?.source ?? 'manual',
    }
    session.kcal = estimateKcal(minutes, session, state.profile.bodyWeightKg)
    saveRecord(session)
    onClose()
  }

  return (
    <div className="sheet-root">
      <button type="button" className="sheet-backdrop" onClick={onClose} aria-label="關閉" />
      <section className="sheet-card sheet-card-compact plan-edit-sheet record-editor">
        <div className="row space-between" style={{ marginBottom: 6 }}>
          <h3>{initial ? '編輯紀錄' : '補紀錄'}</h3>
          <button type="button" className="chip" onClick={onClose}>
            取消
          </button>
        </div>
        <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.82rem' }}>
          {initial
            ? '改完會即刻更新日曆、統計同恢復度。'
            : '之前去咗 gym 但冇用 app 記？喺度補返，日曆、統計同恢復度都會計埋。'}
        </p>

        <div className="record-fields">
          <label>
            <span className="field-label">日期</span>
            <input
              className="input"
              type="date"
              max={today}
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
            />
          </label>
          <label>
            <span className="field-label">開始</span>
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label>
            <span className="field-label">分鐘</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              value={minutes ?? ''}
              onChange={(e) => {
                const n = Number(e.target.value)
                setMinutes(e.target.value === '' || !Number.isFinite(n) ? undefined : Math.round(n))
              }}
            />
          </label>
        </div>
        {future && <p className="record-warn">唔可以補未嚟嘅日子。</p>}

        <span className="field-label">練咗咩</span>
        <div className="pick-grid muscle-grid">
          {PICKABLE_MUSCLES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={focus.includes(m)}
              className={`pick-chip${focus.includes(m) ? ' active' : ''}`}
              onClick={() => setFocus((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]))}
            >
              {MUSCLE_LABELS[m]}
            </button>
          ))}
        </div>
        {!focus.length && exercises.length > 0 && (
          <p className="muted record-hint">冇揀嘅話，會按動作計：{muscleLabel(derivedFocus)}</p>
        )}

        <span className="field-label">動作（可以唔填）</span>
        <div className="stack record-moves">
          {exercises.map((pe) => {
            const ex = getExercise(pe.exerciseId)
            return (
              <div key={pe.id} className="record-move">
                <div className="row space-between">
                  <strong>{ex?.nameZh ?? pe.exerciseId}</strong>
                  <button
                    type="button"
                    className="chip session-delete"
                    aria-label={`刪除${ex?.nameZh ?? '動作'}`}
                    onClick={() => setExercises((prev) => prev.filter((x) => x.id !== pe.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <SetsTable
                  pe={pe}
                  onPatch={(setId, patch) =>
                    patchExercise(pe.id, (x) => ({
                      ...x,
                      sets: x.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
                    }))
                  }
                  onAddSet={
                    pe.kind === 'cardio'
                      ? undefined
                      : () =>
                          patchExercise(pe.id, (x) => {
                            const last = x.sets[x.sets.length - 1]
                            return {
                              ...x,
                              sets: [
                                ...x.sets,
                                {
                                  id: uid('set'),
                                  targetReps: last?.targetReps,
                                  targetWeight: last?.targetWeight,
                                  targetDurationSec: last?.targetDurationSec,
                                  completed: false,
                                },
                              ],
                            }
                          })
                  }
                  onRemoveSet={(setId) =>
                    patchExercise(pe.id, (x) => ({ ...x, sets: x.sets.filter((set) => set.id !== setId) }))
                  }
                />
              </div>
            )
          })}
        </div>
        <button type="button" className="add-exercise-btn" onClick={() => setAdding(true)}>
          <Plus size={16} />
          加動作
        </button>

        <button
          type="button"
          className="btn btn-primary btn-block display-btn"
          style={{ marginTop: 16 }}
          disabled={!canSave}
          onClick={save}
        >
          {initial ? '儲存修改' : '加入紀錄'}
        </button>

        {adding && (
          <AddExerciseSheet
            anyGear
            actionLabel="加入紀錄"
            excludeIds={exercises.map((pe) => pe.exerciseId)}
            initialMuscle={focus.length === 1 ? focus[0] : undefined}
            onClose={() => setAdding(false)}
            onPick={(id) => {
              const built = buildPlannedExercises([id], state.sessions, state.profile)[0]
              setExercises((prev) => [...prev, built])
              setAdding(false)
            }}
          />
        )}
      </section>
    </div>
  )
}
