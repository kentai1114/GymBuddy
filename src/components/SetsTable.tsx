import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { PlannedExercise, PlannedSet } from '@/lib/types'
import { displayLb, lbToKg } from '@/lib/units'

export function SetsTable({
  pe,
  highlightSetId,
  onPatch,
  onAddSet,
  onRemoveSet,
  onCurrentDuration,
}: {
  pe: PlannedExercise
  highlightSetId?: string
  onPatch: (setId: string, patch: Partial<PlannedSet>) => void
  onAddSet?: () => void
  /** Shows a remove button on each row while there is more than one set. */
  onRemoveSet?: (setId: string) => void
  onCurrentDuration?: (sec: number) => void
}) {
  const canRemove = Boolean(onRemoveSet) && pe.sets.length > 1
  if (pe.kind === 'cardio') {
    const set = pe.sets[0]
    if (!set) return null
    const mins = Math.round((set.targetDurationSec ?? 300) / 60)
    return (
      <div className="set-log">
        <div className={rowClass(set, highlightSetId ?? set.id)}>
          <SetMark n={1} state={markState(set, highlightSetId ?? set.id)} />
          <OutlinedField
            label="分鐘"
            value={mins || undefined}
            disabled={set.completed}
            min={1}
            onChange={(m) => {
              const sec = m ? Math.round(m * 60) : undefined
              onPatch(set.id, { targetDurationSec: sec })
              if (sec) onCurrentDuration?.(sec)
            }}
          />
        </div>
      </div>
    )
  }

  const timed = pe.kind === 'timed'

  return (
    <div className="set-log">
      {pe.sets.map((set, i) => (
        <div key={set.id} className={`${rowClass(set, highlightSetId)}${canRemove ? ' removable' : ''}`}>
          <SetMark n={i + 1} state={markState(set, highlightSetId)} />
          {timed ? (
            <>
              <OutlinedField
                label="重量 (lb)"
                value={set.targetWeight != null ? displayLb(set.targetWeight) : undefined}
                disabled={set.completed}
                min={0}
                step={5}
                decimal
                onChange={(n) => onPatch(set.id, { targetWeight: n != null ? lbToKg(n) : undefined })}
              />
              <OutlinedField
                label="秒"
                value={set.targetDurationSec}
                disabled={set.completed}
                min={1}
                onChange={(sec) => {
                  onPatch(set.id, { targetDurationSec: sec })
                  if (sec && set.id === highlightSetId) onCurrentDuration?.(sec)
                }}
              />
            </>
          ) : (
            <>
              <OutlinedField
                label="次數"
                value={set.targetReps}
                disabled={set.completed}
                min={1}
                onChange={(n) => onPatch(set.id, { targetReps: n })}
              />
              <OutlinedField
                label="重量 (lb)"
                value={set.targetWeight != null ? displayLb(set.targetWeight) : undefined}
                disabled={set.completed}
                min={0}
                step={5}
                decimal
                onChange={(n) => onPatch(set.id, { targetWeight: n != null ? lbToKg(n) : undefined })}
              />
            </>
          )}
          {canRemove && (
            <button
              type="button"
              className="set-remove"
              aria-label={`刪除第 ${i + 1} 組`}
              onClick={() => onRemoveSet?.(set.id)}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
      {onAddSet && (
        <button type="button" className="add-set" onClick={onAddSet}>
          <span className="set-hex add">
            <Plus size={13} />
          </span>
          加一組
        </button>
      )}
    </div>
  )
}

function SetMark({ n, state }: { n: number; state: 'current' | 'done' | '' }) {
  return (
    <span className={`set-hex ${state}`}>
      {n}
    </span>
  )
}

function OutlinedField({
  label,
  value,
  disabled,
  min,
  step,
  decimal,
  onChange,
}: {
  label: string
  value: number | undefined
  disabled?: boolean
  min?: number
  step?: number
  decimal?: boolean
  onChange: (value: number | undefined) => void
}) {
  // While the field has focus, show exactly what was typed; the stored value is
  // converted (e.g. lb → kg) and would otherwise be re-rounded on every keystroke.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="set-field">
      <span>{label}</span>
      <input
        className="set-input"
        type="number"
        inputMode={decimal ? 'decimal' : 'numeric'}
        min={min}
        step={step}
        disabled={disabled}
        value={draft ?? value ?? ''}
        onFocus={() => setDraft(value != null ? String(value) : '')}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const raw = e.target.value
          setDraft(raw)
          if (raw === '') return onChange(undefined)
          const n = Number(raw)
          if (Number.isFinite(n)) onChange(n)
        }}
      />
    </label>
  )
}

function markState(set: PlannedSet, highlightSetId?: string): 'current' | 'done' | '' {
  if (set.completed) return 'done'
  if (set.id === highlightSetId) return 'current'
  return ''
}

function rowClass(set: PlannedSet, highlightSetId?: string) {
  const state = markState(set, highlightSetId)
  return `set-row${state ? ` ${state}` : ''}`
}
