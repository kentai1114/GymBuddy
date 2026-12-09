import { parseISO } from 'date-fns'
import type { MuscleGroup, RecoveryAdjust, RecoveryMuscle, WorkoutSession } from './types'
import { MUSCLE_LABELS, getExercise } from '@/data/exercises'

/**
 * Per-muscle recovery, 0–100%, in the spirit of Fitbod:
 * every completed set adds fatigue to its main muscle (1.0) and helper muscles (0.5),
 * scaled by how heavy it was; fatigue fades exponentially and is mostly gone after
 * the muscle's recovery time. A manual "how it feels" setting replaces the estimate
 * at that moment and then keeps recovering from there.
 */
export const RECOVERY_MUSCLES: RecoveryMuscle[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core']

/** Hard sets that take a fresh muscle down to 0%. */
const CAPACITY: Record<RecoveryMuscle, number> = { chest: 12, back: 14, shoulders: 12, arms: 12, legs: 16, core: 12 }
/** Hours until about 90% of the fatigue is gone. */
const RECOVER_HOURS: Record<RecoveryMuscle, number> = { chest: 60, back: 60, shoulders: 48, arms: 48, legs: 72, core: 36 }
const tau = (m: RecoveryMuscle) => RECOVER_HOURS[m] / 2.3

const FULL_BODY: RecoveryMuscle[] = ['legs', 'back', 'shoulders', 'core']

function isRecoveryMuscle(m: MuscleGroup): m is RecoveryMuscle {
  return (RECOVERY_MUSCLES as string[]).includes(m)
}

export type RecoveryStatus = 'fresh' | 'recovering' | 'sore'

export interface MuscleRecovery {
  muscle: RecoveryMuscle
  label: string
  percent: number
  status: RecoveryStatus
  adjusted: boolean
}

export type RecoveryMap = Record<RecoveryMuscle, MuscleRecovery>

export const STATUS_LABEL: Record<RecoveryStatus, string> = {
  fresh: '已恢復',
  recovering: '恢復中',
  sore: '疲勞',
}

function statusOf(percent: number): RecoveryStatus {
  return percent >= 85 ? 'fresh' : percent >= 50 ? 'recovering' : 'sore'
}

/** Fatigue added per muscle by one session's completed sets. */
function sessionStimulus(session: WorkoutSession, bodyKg: number): Partial<Record<RecoveryMuscle, number>> {
  const out: Partial<Record<RecoveryMuscle, number>> = {}
  const add = (m: MuscleGroup, v: number) => {
    if (isRecoveryMuscle(m)) out[m] = (out[m] ?? 0) + v
  }
  for (const pe of session.exercises) {
    const ex = getExercise(pe.exerciseId)
    if (!ex) continue
    for (const set of pe.sets) {
      if (!set.completed) continue
      let load: number
      if (pe.kind === 'cardio') {
        // Cardio mostly tires the legs a little: about one set per 10 minutes.
        load = ((set.actualDurationSec ?? set.targetDurationSec ?? 300) / 600) * 0.6
      } else {
        const w = set.actualWeight ?? set.targetWeight
        const perHand = ex.equipment === 'dumbbell' || ex.equipment === 'kettlebell'
        const heavy = w != null ? Math.min(1, w / (bodyKg * (perHand ? 0.3 : 0.8))) : 0.4
        load = 0.8 + 0.4 * heavy
        // A 40-second HIIT interval is light work for the muscle compared with a hard set.
        if (pe.hiit) load *= 0.5
      }
      if (ex.muscle === 'full_body') FULL_BODY.forEach((m) => add(m, load * 0.6))
      else if (ex.muscle === 'cardio') add('legs', load)
      else add(ex.muscle, load)
      for (const m of ex.secondaryMuscles) {
        if (m === 'full_body') FULL_BODY.forEach((x) => add(x, load * 0.25))
        else add(m, load * 0.5)
      }
    }
  }
  return out
}

export function computeRecovery(
  sessions: WorkoutSession[],
  adjust: RecoveryAdjust | undefined,
  bodyWeightKg: number,
  now = Date.now(),
): RecoveryMap {
  const bodyKg = bodyWeightKg > 0 ? bodyWeightKg : 75
  const fatigue: Record<RecoveryMuscle, number> = { chest: 0, back: 0, shoulders: 0, arms: 0, legs: 0, core: 0 }
  const since: Partial<Record<RecoveryMuscle, number>> = {}

  for (const m of RECOVERY_MUSCLES) {
    const a = adjust?.[m]
    if (!a) continue
    const at = parseISO(a.at).getTime()
    const hours = (now - at) / 3_600_000
    if (!Number.isFinite(at) || hours < 0 || hours > 24 * 10) continue
    fatigue[m] += (1 - Math.max(0, Math.min(100, a.percent)) / 100) * CAPACITY[m] * Math.exp(-hours / tau(m))
    since[m] = at
  }

  for (const s of sessions) {
    if (s.status !== 'completed' && s.status !== 'in_progress') continue
    const when = s.completedAt ?? s.startedAt
    if (!when) continue
    const at = parseISO(when).getTime()
    const hours = (now - at) / 3_600_000
    if (!Number.isFinite(at) || hours < 0 || hours > 24 * 14) continue
    const stim = sessionStimulus(s, bodyKg)
    for (const m of RECOVERY_MUSCLES) {
      const v = stim[m]
      if (!v) continue
      if (since[m] != null && at <= since[m]!) continue // already counted in the manual setting
      fatigue[m] += v * Math.exp(-hours / tau(m))
    }
  }

  return Object.fromEntries(
    RECOVERY_MUSCLES.map((m) => {
      const percent = Math.round(100 * (1 - Math.min(1, fatigue[m] / CAPACITY[m])))
      return [m, { muscle: m, label: MUSCLE_LABELS[m], percent, status: statusOf(percent), adjusted: since[m] != null }]
    }),
  ) as RecoveryMap
}

/** Recovery for any focus id: cardio counts as fresh, full body is the average. */
export function recoveryPercent(map: RecoveryMap, m: MuscleGroup): number {
  if (isRecoveryMuscle(m)) return map[m].percent
  if (m === 'full_body') return Math.round(RECOVERY_MUSCLES.reduce((sum, x) => sum + map[x].percent, 0) / 6)
  return 100
}

/** Manual choices offered in the recovery panel. */
export const FEEL_OPTIONS: Array<{ label: string; percent: number }> = [
  { label: '好攰', percent: 25 },
  { label: '有啲攰', percent: 60 },
  { label: '幾好', percent: 85 },
  { label: '完全恢復', percent: 100 },
]
