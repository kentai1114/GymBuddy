import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { WorkoutSession } from '@/lib/types'
import { getExercise } from '@/data/exercises'
import { useWorkout } from '@/context/WorkoutContext'
import { ExerciseRow } from '@/components/ExerciseRow'
import { AddExerciseSheet } from '@/components/AddExerciseSheet'

/**
 * The plan's exercises with move up / move down / delete, plus "加動作".
 * Exercises with logged sets can't be deleted (history keeps them).
 */
export function PlanEditor({ session, onOpen }: { session: WorkoutSession; onOpen?: (plannedId: string) => void }) {
  const { addExercise, removeExercise, moveExercise } = useWorkout()
  const [adding, setAdding] = useState(false)
  const last = session.exercises.length - 1
  const pending = session.exercises.filter((pe) => !pe.sets.every((set) => set.completed)).length

  return (
    <>
      <div className="ex-timeline editing">
        {session.exercises.map((pe, i) => {
          const ex = getExercise(pe.exerciseId)
          if (!ex) return null
          const logged = pe.sets.some((set) => set.completed)
          const done = pe.sets.every((set) => set.completed)
          // Keep at least one exercise left to do while a workout runs.
          const lastPending = session.status === 'in_progress' && !done && pending <= 1
          return (
            <ExerciseRow
              key={pe.id}
              exercise={ex}
              planned={pe}
              done={done}
              onOpen={() => onOpen?.(pe.id)}
              edit={{
                onUp: i > 0 ? () => moveExercise(session.id, pe.id, -1) : undefined,
                onDown: i < last ? () => moveExercise(session.id, pe.id, 1) : undefined,
                onRemove: logged || lastPending ? undefined : () => removeExercise(session.id, pe.id),
              }}
            />
          )
        })}
      </div>
      <button type="button" className="add-exercise-btn" onClick={() => setAdding(true)}>
        <Plus size={16} />
        加動作
      </button>
      {adding && (
        <AddExerciseSheet
          excludeIds={session.exercises.map((pe) => pe.exerciseId)}
          initialMuscle={session.focus.length === 1 ? session.focus[0] : undefined}
          onClose={() => setAdding(false)}
          onPick={(id) => {
            addExercise(session.id, id)
            setAdding(false)
          }}
        />
      )}
    </>
  )
}
