export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'legs'
  | 'core'
  | 'cardio'
  | 'full_body'
  /** Interval session type (40s on / 20s off), not a muscle. */
  | 'hiit'

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'treadmill'
  | 'none'

/** Gear the user can tick as available. Bodyweight moves without a bar are always available. */
export type Gear = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'kettlebell' | 'treadmill' | 'bar'

/** Muscles the recovery model tracks. */
export type RecoveryMuscle = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core'

/** "How it feels" settings: recovery percent the user picked, and when. */
export type RecoveryAdjust = Partial<Record<RecoveryMuscle, { percent: number; at: string }>>

export type ExerciseKind = 'strength' | 'cardio' | 'timed'

export type Difficulty = 'beginner' | 'intermediate' | 'advanced'

export interface Exercise {
  id: string
  name: string
  nameZh: string
  muscle: MuscleGroup
  secondaryMuscles: MuscleGroup[]
  equipment: Equipment
  kind: ExerciseKind
  instructions: string[]
  defaultSets?: number
  defaultReps?: number
  defaultRestSec?: number
  defaultDurationSec?: number
  difficulty?: Difficulty
}

export interface PlannedSet {
  id: string
  targetReps?: number
  targetWeight?: number
  targetDurationSec?: number
  completed: boolean
  actualReps?: number
  actualWeight?: number
  actualDurationSec?: number
}

export interface PlannedExercise {
  id: string
  exerciseId: string
  kind: ExerciseKind
  sets: PlannedSet[]
  restSec: number
  notes?: string
  /** HIIT interval: the timer runs by itself and the set finishes when it hits zero. */
  hiit?: boolean
}

export interface WorkoutSession {
  id: string
  date: string
  title: string
  focus: MuscleGroup[]
  goal: string
  estimatedMinutes: number
  actualMinutes?: number
  kcal?: number
  exercises: PlannedExercise[]
  startedAt?: string
  completedAt?: string
  status: 'planned' | 'in_progress' | 'completed' | 'skipped'
  source: 'ai' | 'manual' | 'template'
}

export interface UserProfile {
  name: string
  goal: 'strength' | 'hypertrophy' | 'fat_loss' | 'endurance'
  experience: 'beginner' | 'intermediate' | 'advanced'
  daysPerWeek: number
  preferredSplit: 'push_pull_legs' | 'upper_lower' | 'full_body' | 'bro_split'
  bodyWeightKg: number
  /** Equipment available where they train. */
  equipment: Gear[]
}

export interface SuggestInput {
  focus?: MuscleGroup[]
  minutes?: number
  /** Exercise ids of the plan being replaced (換一套); at least half of the new plan must differ. */
  avoid?: string[]
  /** Moves from the last few plans; used only as a soft preference. */
  recent?: string[]
  /** Manual recovery settings, so plans use the same recovery numbers the user sees. */
  recoveryAdjust?: RecoveryAdjust
}

export interface AppState {
  profile: UserProfile
  sessions: WorkoutSession[]
  activeSessionId: string | null
  recoveryAdjust?: RecoveryAdjust
}
