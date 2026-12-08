import type { AppState, PlannedExercise, PlannedSet, UserProfile, WorkoutSession } from './types'
import { createSeedState, normalizeProfile } from './seed'
import { getExercise } from '@/data/exercises'
import { roundToPlates, suggestStartWeight, usesWeight } from './loading'

const KEY = 'gymbuddy-gym-app-v3'
/** Set once unfinished plans have been re-rounded from kg plates to lb plates. */
const LB_PLATES_KEY = 'gymbuddy-lb-plates-v1'

export function loadState(): AppState {
  const seed = createSeedState()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return seed
    const parsed = JSON.parse(raw) as Partial<AppState>
    const profile = normalizeProfile(parsed.profile)
    let sessions = hydrateSessions(parsed.sessions ?? [], profile)
    if (!localStorage.getItem(LB_PLATES_KEY)) {
      sessions = snapUnfinishedToLbPlates(sessions)
      localStorage.setItem(LB_PLATES_KEY, '1')
    }
    return {
      ...seed,
      ...parsed,
      profile,
      sessions,
      activeSessionId: parsed.activeSessionId ?? null,
    }
  } catch {
    return seed
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...state,
        profile: normalizeProfile(state.profile),
      }),
    )
  } catch {
    /* private mode / quota — keep working in memory */
  }
}

function hydrateSessions(sessions: WorkoutSession[], profile: UserProfile): WorkoutSession[] {
  return sessions
    .map((session) => ({
      ...session,
      // Exercises removed from the catalogue drop out of plans not yet finished;
      // finished sessions keep them so history totals stay the same.
      exercises: session.exercises
        .filter((pe) => session.status === 'completed' || getExercise(pe.exerciseId))
        .map((pe) => hydratePlanned(pe, profile)),
    }))
    .filter((session) => session.status === 'completed' || session.exercises.length > 0)
}

function hydratePlanned(pe: PlannedExercise, profile: UserProfile): PlannedExercise {
  const ex = getExercise(pe.exerciseId)
  if (!ex) return pe
  const kind = pe.kind || ex.kind
  return {
    ...pe,
    kind,
    sets: pe.sets.map((set) => hydrateSet(set, kind, ex, profile)),
  }
}

function hydrateSet(
  set: PlannedSet,
  kind: PlannedExercise['kind'],
  ex: NonNullable<ReturnType<typeof getExercise>>,
  profile: UserProfile,
): PlannedSet {
  if (kind === 'cardio') {
    return { ...set, targetDurationSec: set.targetDurationSec ?? ex.defaultDurationSec ?? 300 }
  }
  if (kind === 'timed') {
    return {
      ...set,
      targetDurationSec: set.targetDurationSec ?? ex.defaultDurationSec ?? 45,
      targetWeight: usesWeight(ex) ? (set.targetWeight ?? suggestStartWeight(ex, profile)) : set.targetWeight,
    }
  }
  return {
    ...set,
    targetReps: set.targetReps ?? ex.defaultReps ?? 10,
    targetWeight: usesWeight(ex) ? (set.targetWeight ?? suggestStartWeight(ex, profile)) : set.targetWeight,
  }
}

/** Plans made before loads were rounded in lb (e.g. 45 kg = 99.2 lb) get clean lb targets once. */
function snapUnfinishedToLbPlates(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions.map((session) =>
    session.status === 'completed'
      ? session
      : {
          ...session,
          exercises: session.exercises.map((pe) => {
            const ex = getExercise(pe.exerciseId)
            if (!ex) return pe
            return {
              ...pe,
              sets: pe.sets.map((set) =>
                set.targetWeight != null && !set.completed
                  ? { ...set, targetWeight: roundToPlates(ex, set.targetWeight) }
                  : set,
              ),
            }
          }),
        },
  )
}
