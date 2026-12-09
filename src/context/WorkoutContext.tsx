import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type {
  AppState,
  PlannedExercise,
  PlannedSet,
  RecoveryMuscle,
  SuggestInput,
  UserProfile,
  WorkoutSession,
} from '@/lib/types'
import { computeRecovery, type RecoveryMap } from '@/lib/recovery'
import type { SuggestionResult } from '@/lib/ai-suggest'
import { loadState, saveState } from '@/lib/storage'
import { buildPlannedExercises, suggestWorkoutWithLlm } from '@/lib/ai-suggest'
import { finishStats } from '@/lib/stats'
import { localDateKey, uid } from '@/lib/utils'
import { normalizeProfile } from '@/lib/seed'
import { hiitPlanned } from '@/lib/hiit'

interface WorkoutContextValue {
  state: AppState
  todaySession: WorkoutSession | null
  completedToday: WorkoutSession | null
  completedTodayList: WorkoutSession[]
  adoptSuggestion: (session?: WorkoutSession) => Promise<WorkoutSession>
  generateSuggestion: (input?: SuggestInput) => Promise<SuggestionResult>
  startSession: (sessionId: string) => void
  updateProfile: (patch: Partial<UserProfile>) => void
  updateSet: (
    sessionId: string,
    exerciseId: string,
    setId: string,
    patch: Partial<PlannedSet>,
  ) => void
  replaceExercise: (sessionId: string, plannedId: string, newExerciseId: string) => void
  addExercise: (sessionId: string, exerciseId: string) => void
  removeExercise: (sessionId: string, plannedId: string) => void
  moveExercise: (sessionId: string, plannedId: string, delta: -1 | 1) => void
  addSet: (sessionId: string, plannedId: string) => void
  updatePlanned: (
    sessionId: string,
    plannedId: string,
    patch: Partial<Pick<PlannedExercise, 'restSec' | 'notes'>>,
  ) => void
  completeSet: (
    sessionId: string,
    exerciseId: string,
    setId: string,
    patch?: Partial<PlannedSet>,
  ) => void
  finishSession: (sessionId: string) => void
  deleteSession: (sessionId: string) => void
  /** Add or replace a finished session typed in by hand (e.g. a past gym day). */
  saveRecord: (session: WorkoutSession) => void
  recovery: RecoveryMap
  /** Set how a muscle feels now (0–100), or null to go back to the estimate. */
  adjustRecovery: (muscle: RecoveryMuscle, percent: number | null) => void
}

const WorkoutContext = createContext<WorkoutContextValue | null>(null)

export function WorkoutProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState())

  useEffect(() => {
    saveState(state)
  }, [state])

  const todayKey = localDateKey()

  const completedTodayList = useMemo(() => {
    return state.sessions.filter((s) => s.status === 'completed' && s.date === todayKey)
  }, [state.sessions, todayKey])

  const completedToday = completedTodayList[0] ?? null

  const todaySession = useMemo(() => {
    if (state.activeSessionId) {
      const active = state.sessions.find((s) => s.id === state.activeSessionId) ?? null
      if (active && active.status !== 'completed') return active
    }
    return (
      state.sessions.find(
        (s) =>
          s.date === todayKey && (s.status === 'planned' || s.status === 'in_progress'),
      ) ?? null
    )
  }, [state, todayKey])

  const generateSuggestion = useCallback(
    async (input?: SuggestInput) => {
      return suggestWorkoutWithLlm(state.sessions, state.profile, {
        ...input,
        recoveryAdjust: state.recoveryAdjust,
      })
    },
    [state.sessions, state.profile, state.recoveryAdjust],
  )

  const adoptSuggestion = useCallback(
    async (session?: WorkoutSession) => {
      const next =
        session ??
        (await suggestWorkoutWithLlm(state.sessions, state.profile, { recoveryAdjust: state.recoveryAdjust }))
          .session
      setState((prev) => ({
        ...prev,
        sessions: [next, ...prev.sessions.filter((s) => s.status !== 'planned')],
        activeSessionId: null,
      }))
      return next
    },
    [state.sessions, state.profile, state.recoveryAdjust],
  )

  const startSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      activeSessionId: sessionId,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, status: 'in_progress', startedAt: s.startedAt ?? new Date().toISOString() }
          : s,
      ),
    }))
  }, [])

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: normalizeProfile({ ...prev.profile, ...patch }),
    }))
  }, [])

  const updateSet = useCallback(
    (sessionId: string, exerciseId: string, setId: string, patch: Partial<PlannedSet>) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s
          return {
            ...s,
            exercises: s.exercises.map((e) => {
              if (e.id !== exerciseId) return e
              return {
                ...e,
                sets: e.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
              }
            }),
          }
        }),
      }))
    },
    [],
  )

  const replaceExercise = useCallback((sessionId: string, plannedId: string, newExerciseId: string) => {
    setState((prev) => {
      const build = (old: PlannedExercise) =>
        old.hiit
          ? hiitPlanned(newExerciseId, old.sets.length, prev.profile)
          : buildPlannedExercises([newExerciseId], prev.sessions, prev.profile)[0]
      return {
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s
          return {
            ...s,
            exercises: s.exercises.map((e) =>
              e.id === plannedId ? { ...build(e), id: e.id } : e,
            ),
          }
        }),
      }
    })
  }, [])

  const addExercise = useCallback((sessionId: string, exerciseId: string) => {
    setState((prev) => {
      const session = prev.sessions.find((s) => s.id === sessionId)
      if (!session) return prev
      // In a HIIT-only session, added moves become intervals too.
      const hiitRounds =
        session.focus.length === 1 && session.focus[0] === 'hiit'
          ? session.exercises.find((e) => e.hiit)?.sets.length
          : undefined
      const built = hiitRounds
        ? hiitPlanned(exerciseId, hiitRounds, prev.profile)
        : buildPlannedExercises(
            [exerciseId],
            prev.sessions,
            prev.profile,
            undefined,
            session.estimatedMinutes,
          )[0]
      return {
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId ? { ...s, exercises: [...s.exercises, built] } : s,
        ),
      }
    })
  }, [])

  /** Removes an exercise; ones with logged sets stay so the history keeps them. */
  const removeExercise = useCallback((sessionId: string, plannedId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              exercises: s.exercises.filter(
                (e) => e.id !== plannedId || e.sets.some((set) => set.completed),
              ),
            }
          : s,
      ),
    }))
  }, [])

  const moveExercise = useCallback((sessionId: string, plannedId: string, delta: -1 | 1) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s
        const i = s.exercises.findIndex((e) => e.id === plannedId)
        const j = i + delta
        if (i < 0 || j < 0 || j >= s.exercises.length) return s
        const next = [...s.exercises]
        ;[next[i], next[j]] = [next[j], next[i]]
        return { ...s, exercises: next }
      }),
    }))
  }, [])

  const addSet = useCallback((sessionId: string, plannedId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s
        return {
          ...s,
          exercises: s.exercises.map((e) => {
            if (e.id !== plannedId) return e
            const last = e.sets[e.sets.length - 1]
            const next: PlannedSet = {
              id: uid('set'),
              targetReps: last?.targetReps,
              targetWeight: last?.targetWeight,
              targetDurationSec: last?.targetDurationSec,
              completed: false,
            }
            return { ...e, sets: [...e.sets, next] }
          }),
        }
      }),
    }))
  }, [])

  const updatePlanned = useCallback(
    (
      sessionId: string,
      plannedId: string,
      patch: Partial<Pick<PlannedExercise, 'restSec' | 'notes'>>,
    ) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s
          return {
            ...s,
            exercises: s.exercises.map((e) => (e.id === plannedId ? { ...e, ...patch } : e)),
          }
        }),
      }))
    },
    [],
  )

  const completeSet = useCallback(
    (
      sessionId: string,
      exerciseId: string,
      setId: string,
      patch?: Partial<PlannedSet>,
    ) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s
          return {
            ...s,
            exercises: s.exercises.map((e) => {
              if (e.id !== exerciseId) return e
              return {
                ...e,
                sets: e.sets.map((set) =>
                  set.id === setId
                    ? {
                        ...set,
                        completed: true,
                        actualReps: patch?.actualReps ?? set.targetReps,
                        actualWeight: patch?.actualWeight ?? set.targetWeight,
                        actualDurationSec: patch?.actualDurationSec ?? set.targetDurationSec,
                      }
                    : set,
                ),
              }
            }),
          }
        }),
      }))
    },
    [],
  )

  const finishSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      activeSessionId: null,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s
        return {
          ...s,
          status: 'completed',
          ...finishStats(s, prev.profile.bodyWeightKg),
        }
      }),
    }))
  }, [])

  const deleteSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      activeSessionId: prev.activeSessionId === sessionId ? null : prev.activeSessionId,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }))
  }, [])

  const saveRecord = useCallback((session: WorkoutSession) => {
    setState((prev) => {
      const exists = prev.sessions.some((s) => s.id === session.id)
      return {
        ...prev,
        sessions: exists
          ? prev.sessions.map((s) => (s.id === session.id ? session : s))
          : [...prev.sessions, session],
      }
    })
  }, [])

  // Recomputed when history or manual settings change; also ticks every 10 minutes.
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setClock(Date.now()), 10 * 60 * 1000)
    return () => window.clearInterval(t)
  }, [])
  const recovery = useMemo(
    () => computeRecovery(state.sessions, state.recoveryAdjust, state.profile.bodyWeightKg, clock),
    [state.sessions, state.recoveryAdjust, state.profile.bodyWeightKg, clock],
  )

  const adjustRecovery = useCallback((muscle: RecoveryMuscle, percent: number | null) => {
    setState((prev) => {
      const next = { ...(prev.recoveryAdjust ?? {}) }
      if (percent == null) delete next[muscle]
      else next[muscle] = { percent, at: new Date().toISOString() }
      return { ...prev, recoveryAdjust: next }
    })
    setClock(Date.now())
  }, [])

  const value: WorkoutContextValue = {
    state,
    todaySession,
    completedToday,
    completedTodayList,
    adoptSuggestion,
    generateSuggestion,
    startSession,
    updateProfile,
    updateSet,
    replaceExercise,
    addExercise,
    removeExercise,
    moveExercise,
    addSet,
    updatePlanned,
    completeSet,
    finishSession,
    deleteSession,
    saveRecord,
    recovery,
    adjustRecovery,
  }

  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>
}

export function useWorkout() {
  const ctx = useContext(WorkoutContext)
  if (!ctx) throw new Error('useWorkout must be used within WorkoutProvider')
  return ctx
}
