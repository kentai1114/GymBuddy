import type { Exercise } from '@/lib/types'

/** Written steps for an exercise, shown under the demo clip. */
export function HowTo({ exercise }: { exercise: Exercise }) {
  return (
    <div className="howto sheet-howto">
      <ol className="howto-steps">
        {exercise.instructions.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </div>
  )
}
