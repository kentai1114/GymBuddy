import { ArrowDown, ArrowUp, MoreHorizontal, Trash2 } from 'lucide-react'
import type { Exercise, PlannedExercise } from '@/lib/types'
import { ExerciseDemo } from '@/components/ExerciseDemo'
import { MuscleMap } from '@/components/MuscleMap'
import { prescriptionText } from '@/lib/utils'

export function ExerciseRow({
  exercise,
  planned,
  done,
  onOpen,
  onMore,
  edit,
}: {
  exercise: Exercise
  planned: PlannedExercise
  done?: boolean
  onOpen: () => void
  onMore?: () => void
  /** Edit mode controls; a missing handler shows that control disabled. */
  edit?: { onUp?: () => void; onDown?: () => void; onRemove?: () => void }
}) {
  return (
    <div className={`ex-row${done ? ' done' : ''}`}>
      <button type="button" className="ex-row-main" onClick={onOpen}>
        <span className="ex-row-thumb">
          <ExerciseDemo
            exerciseId={exercise.id}
          />
          <span className="ex-row-map">
            <MuscleMap muscle={exercise.muscle} />
          </span>
        </span>
        <span className="ex-row-copy">
          <strong>{exercise.nameZh}</strong>
          <span className="muted">{prescriptionText(planned)}</span>
        </span>
      </button>
      {edit ? (
        <div className="ex-row-edit">
          <button type="button" aria-label="上移" disabled={!edit.onUp} onClick={edit.onUp}>
            <ArrowUp size={16} />
          </button>
          <button type="button" aria-label="下移" disabled={!edit.onDown} onClick={edit.onDown}>
            <ArrowDown size={16} />
          </button>
          <button
            type="button"
            className="danger"
            aria-label="刪除"
            disabled={!edit.onRemove}
            onClick={edit.onRemove}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ) : onMore && (
        <button type="button" className="ex-row-more" onClick={onMore} aria-label="換動作">
          <MoreHorizontal size={18} />
        </button>
      )}
    </div>
  )
}
