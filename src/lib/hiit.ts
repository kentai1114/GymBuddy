import type { Exercise, Gear, PlannedExercise, UserProfile } from './types'
import { getExercise } from '@/data/exercises'
import { canDo } from './gear'
import { suggestStartWeight, usesWeight } from './loading'
import { uid } from './utils'

/** Work and rest for each HIIT interval. */
export const HIIT_WORK_SEC = 40
export const HIIT_REST_SEC = 20

/**
 * Moves that work as 40-second intervals, ordered so that a plan taken from the
 * top alternates legs, upper body, core and cardio.
 */
const HIIT_POOL = [
  'jump-squat',
  'push-up',
  'mountain-climber',
  'jumping-jack',
  'kettlebell-swing',
  'reverse-lunge',
  'plank',
  'high-knees',
  'bicycle-crunch',
  'rower',
  'kb-thruster',
  'star-jump',
  'bodyweight-squat',
  'jump-rope',
  'bike-intervals',
  'sit-up',
  'decline-push-up',
  'db-squat',
]

/** Easy steady cardio for warm-up and cool-down, most preferred first. */
const EASY_CARDIO = ['incline-walk', 'elliptical', 'jump-rope', 'jumping-jack', 'star-jump']

/** Easy-cardio moves too bouncy to cool down with. */
export const NOT_FOR_COOL_DOWN = ['jump-rope', 'jumping-jack', 'star-jump']

export function isHiitMove(id: string): boolean {
  return HIIT_POOL.includes(id)
}

/**
 * HIIT moves the user's gear allows. Moves from the plan being replaced go last,
 * then moves from recent plans; otherwise the pool order is kept.
 */
export function hiitCandidates(
  gear: readonly Gear[],
  avoid: readonly string[] = [],
  recent: readonly string[] = [],
  exclude: readonly string[] = [],
): Exercise[] {
  const rank = (id: string) => (avoid.includes(id) ? 2 : recent.includes(id) ? 1 : 0)
  return HIIT_POOL.map((id) => getExercise(id))
    .filter((e): e is Exercise => Boolean(e) && canDo(e as Exercise, gear) && !exclude.includes((e as Exercise).id))
    .sort((a, b) => rank(a.id) - rank(b.id))
}

export function easyCardio(gear: readonly Gear[], exclude: readonly string[] = []): Exercise | undefined {
  return EASY_CARDIO.map((id) => getExercise(id)).find(
    (e): e is Exercise => Boolean(e) && canDo(e as Exercise, gear) && !exclude.includes((e as Exercise).id),
  )
}

/** One HIIT station: `rounds` × 40 s work, 20 s rest. Loads are kept light. */
export function hiitPlanned(exerciseId: string, rounds: number, profile: UserProfile): PlannedExercise {
  const ex = getExercise(exerciseId)
  if (!ex) throw new Error(`未知動作: ${exerciseId}`)
  const weight = usesWeight(ex) ? suggestStartWeight({ ...ex, kind: 'timed' }, profile, 20) : undefined
  return {
    id: uid('pe'),
    exerciseId,
    kind: 'timed',
    hiit: true,
    restSec: HIIT_REST_SEC,
    sets: Array.from({ length: Math.max(1, rounds) }, () => ({
      id: uid('set'),
      targetDurationSec: HIIT_WORK_SEC,
      targetWeight: weight,
      completed: false,
    })),
  }
}
