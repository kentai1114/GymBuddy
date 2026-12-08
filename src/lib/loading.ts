import type { Exercise, UserProfile } from './types'
import { KG_PER_LB, lbToKg } from './units'

/**
 * Starting-load estimates so a plan never says "3 組 x 10 次" with no weight.
 *
 * Numbers are a working-set load for the exercise's default rep range,
 * expressed as a fraction of body weight. Dumbbell and kettlebell entries are
 * PER HAND (that is what people read off the rack), everything else is the
 * total on the bar / the pin on the stack.
 */
const BODYWEIGHT_FRACTION: Record<string, number> = {
  // barbell
  'bench-press': 0.6,
  'close-grip-bench': 0.5,
  squat: 0.85,
  'front-squat': 0.65,
  'box-squat': 0.75,
  deadlift: 1.05,
  rdl: 0.75,
  'good-morning': 0.4,
  'barbell-row': 0.6,
  't-bar-row': 0.55,
  ohp: 0.42,
  'skull-crusher': 0.28,
  'barbell-curl': 0.32,
  'hip-thrust': 1.0,
  // dumbbell (per hand)
  'incline-db-press': 0.22,
  'db-bench': 0.25,
  'decline-db-press': 0.22,
  'db-row': 0.28,
  'db-shoulder-press': 0.16,
  'arnold-press': 0.14,
  'lateral-raise': 0.07,
  'front-raise': 0.07,
  'rear-delt-fly': 0.06,
  shrug: 0.3,
  'hammer-curl': 0.14,
  'preacher-curl': 0.12,
  'concentration-curl': 0.12,
  'overhead-triceps': 0.16,
  'tricep-kickback': 0.08,
  'goblet-squat': 0.28,
  'walking-lunge': 0.18,
  'reverse-lunge': 0.18,
  'bulgarian-split': 0.16,
  'step-up': 0.18,
  'russian-twist': 0.1,
  'farmer-carry': 0.35,
  // cable + machine (stack)
  'lat-pulldown': 0.65,
  'seated-row': 0.6,
  'straight-arm-pulldown': 0.25,
  'cable-fly': 0.16,
  'pec-deck': 0.35,
  'face-pull': 0.2,
  'triceps-pushdown': 0.32,
  'cable-crunch': 0.35,
  'machine-chest-press': 0.55,
  'machine-shoulder-press': 0.35,
  'leg-press': 1.5,
  'leg-curl': 0.35,
  'leg-extension': 0.4,
  'calf-raise': 0.6,
  'seated-calf': 0.45,
  'hip-abduction': 0.35,
  'assisted-pull-up': 0.35,
  // kettlebell (per hand)
  'kettlebell-swing': 0.2,
  'kb-row': 0.2,
  'kb-press': 0.12,
  'kb-single-leg-deadlift': 0.2,
  'kb-thruster': 0.12,
  // added moves
  'incline-bench-press': 0.5,
  'decline-bench-press': 0.6,
  'reverse-grip-row': 0.55,
  'rack-pull': 1.1,
  'upright-row': 0.3,
  'barbell-shrug': 0.8,
  'ez-bar-curl': 0.3,
  'reverse-curl': 0.22,
  'wrist-curl': 0.25,
  'barbell-lunge': 0.45,
  'sumo-deadlift': 1.0,
  'ab-rollout': 0.27,
  'db-fly': 0.14,
  'incline-db-fly': 0.12,
  'db-pullover': 0.2,
  'db-bent-row': 0.22,
  'db-curl': 0.14,
  'incline-db-curl': 0.1,
  'db-skull-crusher': 0.1,
  'db-squat': 0.22,
  'db-rdl': 0.25,
  'db-calf-raise': 0.25,
  'db-side-bend': 0.25,
  'low-cable-fly': 0.12,
  'vbar-pulldown': 0.6,
  'reverse-grip-pulldown': 0.6,
  'single-arm-cable-row': 0.3,
  'cable-lateral-raise': 0.06,
  'cable-front-raise': 0.12,
  'cable-curl': 0.3,
  'rope-pushdown': 0.28,
  'cable-overhead-triceps': 0.25,
  'cable-pull-through': 0.4,
  'pallof-press': 0.15,
  'cable-chop': 0.2,
  'smith-bench': 0.5,
  'smith-squat': 0.7,
  'reverse-pec-deck': 0.25,
  'hack-squat': 1.0,
  'seated-leg-curl': 0.35,
  'hip-adduction': 0.4,
  'leg-press-calf': 1.0,
  'ab-machine': 0.3,
}

const EQUIPMENT_FALLBACK: Partial<Record<Exercise['equipment'], number>> = {
  barbell: 0.5,
  dumbbell: 0.15,
  cable: 0.35,
  machine: 0.5,
  kettlebell: 0.2,
}

const EXPERIENCE_FACTOR: Record<UserProfile['experience'], number> = {
  beginner: 0.72,
  intermediate: 1,
  advanced: 1.28,
}

const GOAL_FACTOR: Record<UserProfile['goal'], number> = {
  strength: 1.05,
  hypertrophy: 1,
  fat_loss: 0.9,
  endurance: 0.85,
}

/** Gyms here are in lb: kettlebells as sold in lb. */
const KETTLEBELLS_LB = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100]

/** Does this exercise take an external load at all? */
export function usesWeight(ex: Exercise): boolean {
  if (ex.kind === 'cardio') return false
  if (BODYWEIGHT_FRACTION[ex.id] != null) return true
  return EQUIPMENT_FALLBACK[ex.equipment] != null
}

function snap(value: number, step: number): number {
  return Math.round(value / step) * step
}

/** Round a load to what a lb gym can give you; takes and returns kg. */
export function roundToPlates(ex: Exercise, kg: number): number {
  const lb = kg / KG_PER_LB
  let out: number
  switch (ex.equipment) {
    case 'barbell':
      out = Math.max(45, snap(lb, 5))
      break
    case 'kettlebell':
      out = KETTLEBELLS_LB.reduce((best, k) => (Math.abs(k - lb) < Math.abs(best - lb) ? k : best))
      break
    case 'dumbbell':
      out = Math.max(5, lb < 15 ? snap(lb, 2.5) : snap(lb, 5))
      break
    default:
      out = Math.max(10, snap(lb, 5))
  }
  return lbToKg(out)
}

/**
 * Best guess at a first working weight when there is no history to progress
 * from. Returns undefined for bodyweight and cardio work.
 */
export function suggestStartWeight(
  ex: Exercise,
  profile: UserProfile,
  reps?: number,
): number | undefined {
  const fraction = BODYWEIGHT_FRACTION[ex.id] ?? EQUIPMENT_FALLBACK[ex.equipment]
  if (fraction == null) return undefined

  const bodyWeight = profile.bodyWeightKg > 0 ? profile.bodyWeightKg : 75
  const target = reps ?? ex.defaultReps ?? 10
  const repFactor = target >= 15 ? 0.85 : target <= 5 ? 1.15 : 1

  const raw =
    bodyWeight *
    fraction *
    EXPERIENCE_FACTOR[profile.experience] *
    GOAL_FACTOR[profile.goal] *
    repFactor

  return Math.min(300, roundToPlates(ex, raw))
}

/** Smallest load above `from` that the gym can actually give you. */
function nextIncrement(ex: Exercise, from: number): number {
  const lb = Math.round((from / KG_PER_LB) * 2) / 2
  switch (ex.equipment) {
    case 'kettlebell':
      return lbToKg(KETTLEBELLS_LB.find((k) => k > lb) ?? lb + 10)
    case 'dumbbell':
      return lbToKg(lb < 15 ? lb + 2.5 : lb + 5)
    default:
      return lbToKg(lb + 5)
  }
}

/** Next-session target once a previous working weight is known. */
export function progressWeight(ex: Exercise, profile: UserProfile, previous: number): number {
  if (profile.goal !== 'strength' && profile.goal !== 'hypertrophy') {
    return Math.min(300, roundToPlates(ex, previous))
  }
  const gain = profile.goal === 'strength' ? 0.025 : 0.015
  const rounded = roundToPlates(ex, previous * (1 + gain))
  return Math.min(300, rounded > previous + 0.01 ? rounded : nextIncrement(ex, previous))
}
