import type {
  Exercise,
  Gear,
  MuscleGroup,
  PlannedExercise,
  SuggestInput,
  UserProfile,
  WorkoutSession,
} from './types'
import { EXERCISES, getExercise, MUSCLE_LABELS } from '@/data/exercises'
import { lastCompleted, localDateKey, uid, formatMinutes } from './utils'
import { chatCompletion, extractJsonObject } from './openai'
import { progressWeight, roundToPlates, suggestStartWeight, usesWeight } from './loading'
import { hasLlmConfigured, resolveLlm } from './settings'
import { TARGET_MINUTES } from './stats'
import { ALL_GEAR, canDo, gearSummary } from './gear'
import { RECOVERY_MUSCLES, STATUS_LABEL, computeRecovery, recoveryPercent, type RecoveryMap } from './recovery'
import { HIIT_REST_SEC, HIIT_WORK_SEC, NOT_FOR_COOL_DOWN, easyCardio, hiitCandidates, hiitPlanned } from './hiit'

const VALID_MUSCLES = new Set<MuscleGroup>([
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'core',
  'cardio',
  'full_body',
  'hiit',
])

type FocusPlan = {
  focus: MuscleGroup[]
  title: string
  goal: string
  exerciseIds: string[]
  estimatedMinutes: number
  reason: string
}

const TEMPLATES: FocusPlan[] = [
  {
    focus: ['chest', 'shoulders', 'arms'],
    title: '今日練胸肩',
    goal: '胸、肩、三頭 — 跟住示範片做就得',
    exerciseIds: ['bench-press', 'incline-db-press', 'ohp', 'lateral-raise', 'triceps-pushdown'],
    estimatedMinutes: TARGET_MINUTES,
    reason: '呢啲部位已經休息夠，今日推類最啱。',
  },
  {
    focus: ['back', 'arms'],
    title: '今日練背',
    goal: '背同二頭 — 跟住示範片做就得',
    exerciseIds: ['pull-up', 'barbell-row', 'lat-pulldown', 'face-pull', 'barbell-curl'],
    estimatedMinutes: TARGET_MINUTES,
    reason: '背部同手臂已恢復，今日拉類最啱。',
  },
  {
    focus: ['legs', 'core'],
    title: '今日練腿',
    goal: '下肢同核心 — 跟住示範片做就得',
    exerciseIds: ['squat', 'rdl', 'leg-press', 'walking-lunge', 'hanging-leg-raise'],
    estimatedMinutes: TARGET_MINUTES,
    reason: '腿已經休息夠，今日練下肢。',
  },
  {
    focus: ['shoulders', 'core', 'cardio'],
    title: '今日練肩',
    goal: '肩部 + 輕有氧收尾 — 跟住示範片做就得',
    exerciseIds: ['ohp', 'lateral-raise', 'face-pull', 'plank', 'treadmill-run-5'],
    estimatedMinutes: TARGET_MINUTES,
    reason: '大肌群仲要休息，今日做肩同輕有氧。',
  },
  {
    focus: ['full_body', 'cardio'],
    title: '今日全身',
    goal: '全身複合動作 — 跟住示範片做就得',
    exerciseIds: ['kettlebell-swing', 'squat', 'pull-up', 'bench-press', 'bike-intervals'],
    estimatedMinutes: TARGET_MINUTES,
    reason: '幾個部位都恢復得差唔多，今日全身帶過。',
  },
]

function recoveryFor(sessions: WorkoutSession[], profile: UserProfile, input?: SuggestInput): RecoveryMap {
  return computeRecovery(sessions, input?.recoveryAdjust, profile.bodyWeightKg)
}

function scorePlan(plan: FocusPlan, sessions: WorkoutSession[], rec: RecoveryMap): number {
  // Average readiness of the muscles the template trains: 100% → +1, 70% → 0, 40% → −1.
  // Cardio is left out so templates with a cardio finisher don't look fresher.
  const trained = plan.focus.filter((m) => m !== 'cardio')
  let score = trained.length
    ? trained.reduce((sum, m) => sum + (recoveryPercent(rec, m) - 70) / 30, 0) / trained.length
    : 0
  const last = lastCompleted(sessions)
  if (last) {
    const overlap = plan.focus.filter((m) => last.focus.includes(m)).length
    score -= overlap * 0.8
  }
  return score
}

function lastWeight(sessions: WorkoutSession[], exerciseId: string): number | undefined {
  const ordered = [...sessions]
    .filter((s) => s.status === 'completed' && s.completedAt)
    .sort((a, b) => (b.completedAt! > a.completedAt! ? 1 : -1))

  for (const s of ordered) {
    for (const e of s.exercises) {
      if (e.exerciseId !== exerciseId) continue
      const lastSet = [...e.sets]
        .reverse()
        .find((x) => (x.actualWeight ?? x.targetWeight) != null)
      const w = lastSet?.actualWeight ?? lastSet?.targetWeight
      if (w != null) return w
    }
  }
  return undefined
}

function scaleSets(ex: Exercise, minutes: number, override?: number): number {
  if (override != null) return override
  let sets = ex.defaultSets ?? 3
  if (minutes >= 150) sets += 1
  else if (minutes >= 120) sets += 1
  else if (minutes >= 90 && sets >= 4) sets += 1
  else if (minutes <= 30) sets = Math.min(sets, 3)
  else if (minutes <= 45 && sets >= 4) sets -= 1
  return Math.max(2, sets)
}

function scaleCardioSec(ex: Exercise, minutes: number, override?: number): number {
  if (override != null) return override
  const base = ex.defaultDurationSec ?? 300
  if (minutes >= 150) return Math.round(base * 1.6)
  if (minutes >= 120) return Math.round(base * 1.4)
  if (minutes >= 90) return Math.round(base * 1.2)
  return base
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(/[^\d.-]/g, ''))
    if (Number.isFinite(n) && n > 0) return n
  }
  return undefined
}

export function buildPlannedExercises(
  exerciseIds: string[],
  sessions: WorkoutSession[],
  profile: UserProfile,
  details?: Array<{
    exerciseId: string
    sets?: number
    reps?: number
    restSec?: number
    weight?: number
    durationSec?: number
  }>,
  minutes = TARGET_MINUTES,
): PlannedExercise[] {
  return exerciseIds.map((exerciseId) => {
    const ex = getExercise(exerciseId)
    if (!ex) {
      throw new Error(`未知動作: ${exerciseId}`)
    }
    const detail = details?.find((d) => d.exerciseId === exerciseId)
    const restSec =
      finiteNumber(detail?.restSec) ?? ex.defaultRestSec ?? (ex.kind === 'cardio' ? 60 : 75)
    const prev = lastWeight(sessions, exerciseId)
    const reps = finiteNumber(detail?.reps) ?? ex.defaultReps ?? 10
    const llmWeight = finiteNumber(detail?.weight)
    const weight =
      (llmWeight != null ? roundToPlates(ex, llmWeight) : undefined) ??
      (prev != null
        ? progressWeight(ex, profile, prev)
        : suggestStartWeight(ex, profile, reps))

    if (ex.kind === 'cardio') {
      return {
        id: uid('pe'),
        exerciseId,
        kind: 'cardio',
        restSec,
        sets: [
          {
            id: uid('set'),
            targetDurationSec: scaleCardioSec(ex, minutes, finiteNumber(detail?.durationSec)),
            completed: false,
          },
        ],
      }
    }

    if (ex.kind === 'timed') {
      const sets = scaleSets(ex, minutes, finiteNumber(detail?.sets))
      const hold = finiteNumber(detail?.durationSec) ?? ex.defaultDurationSec ?? 45
      return {
        id: uid('pe'),
        exerciseId,
        kind: 'timed',
        restSec,
        sets: Array.from({ length: sets }, () => ({
          id: uid('set'),
          targetDurationSec: hold,
          targetWeight: usesWeight(ex) ? weight : undefined,
          completed: false,
        })),
      }
    }

    const sets = scaleSets(ex, minutes, finiteNumber(detail?.sets))
    return {
      id: uid('pe'),
      exerciseId,
      kind: 'strength',
      restSec,
      sets: Array.from({ length: sets }, () => ({
        id: uid('set'),
        targetReps: reps,
        targetWeight: usesWeight(ex) ? weight : undefined,
        completed: false,
      })),
    }
  })
}

/** Flags plans whose weights came from body-weight estimates instead of history. */
function weightNote(
  sessions: WorkoutSession[],
  session: WorkoutSession,
  profile: UserProfile,
): string {
  const estimated = session.exercises.some(
    (pe) => pe.sets[0]?.targetWeight != null && lastWeight(sessions, pe.exerciseId) == null,
  )
  if (!estimated) return ''
  const level =
    profile.experience === 'beginner' ? '新手' : profile.experience === 'advanced' ? '進階' : '中階'
  const body =
    profile.bodyWeightKg > 0 ? `你 ${Math.round(profile.bodyWeightKg * 10) / 10} kg 體重` : '你嘅體型'
  return `未做過嘅動作，重量係按${body}同「${level}」估嘅起步值，第一組當試重，唔順就即場改。`
}

/** Explains the equipment filter when it is on, and warns when it leaves too few moves. */
function gearNote(profile: UserProfile, picked: number, minutes: number): string {
  if (profile.equipment.length === ALL_GEAR.length) return ''
  const base = `只用你有嘅器材（${gearSummary(profile.equipment)}）。`
  const want = targetExerciseCount(minutes)
  if (picked < want) return `${base}合適嘅動作得 ${picked} 個，可以每個加多組，或者喺「有咩器材」加返其他器材。`
  return base
}

function recoveryNotes(rec: RecoveryMap): string[] {
  return RECOVERY_MUSCLES.map((m) => `${rec[m].label}: ${rec[m].percent}%（${STATUS_LABEL[rec[m].status]}）`)
}

export interface SuggestionResult {
  session: WorkoutSession
  reason: string
  recoveryNotes: string[]
  source: 'llm' | 'heuristic'
  model?: string
}

function resolveFocus(focus: MuscleGroup[]): MuscleGroup[] {
  if (focus.includes('full_body')) {
    return ['chest', 'back', 'shoulders', 'arms', 'legs', 'core']
  }
  return focus.filter((m) => VALID_MUSCLES.has(m) && m !== 'hiit')
}

export function targetExerciseCount(minutes: number): number {
  if (minutes <= 30) return 3
  if (minutes <= 45) return 4
  if (minutes <= 60) return 5
  if (minutes <= 90) return 8
  if (minutes <= 120) return 10
  if (minutes <= 150) return 12
  return 14
}

function isCompound(ex: Exercise): boolean {
  return (
    ex.kind === 'strength' &&
    (ex.equipment === 'barbell' ||
      ex.id === 'pull-up' ||
      ex.id === 'chest-dip' ||
      ex.id === 'kettlebell-swing')
  )
}

const SYNERGY: Partial<Record<MuscleGroup, MuscleGroup[]>> = {
  chest: ['shoulders', 'arms'],
  back: ['arms'],
  shoulders: ['arms'],
  legs: ['core'],
  arms: ['shoulders'],
  cardio: ['full_body', 'legs'],
  core: ['cardio'],
}

function pickExerciseIds(
  focus: MuscleGroup[],
  minutes: number,
  gear: readonly Gear[],
  avoid: readonly string[] = [],
  recent: readonly string[] = [],
): string[] {
  const usable = EXERCISES.filter((e) => canDo(e, gear))
  /** Moves from the plan being replaced sort last, then moves from recent plans. */
  const fresh = (e: Exercise) => (avoid.includes(e.id) ? 0 : recent.includes(e.id) ? 1 : 2)
  const muscles = resolveFocus(focus)
  const count = targetExerciseCount(minutes)
  const picked: string[] = []
  const used = new Set<string>()

  const primary = muscles.length ? muscles : (['full_body'] as MuscleGroup[])

  const listFor = (m: MuscleGroup) =>
    usable
      .filter((e) => e.muscle === m)
      .sort((a, b) => fresh(b) - fresh(a) || Number(isCompound(b)) - Number(isCompound(a)))

  let guard = 0
  while (picked.length < count && guard < 24) {
    for (const m of primary) {
      const next = listFor(m).find((e) => !used.has(e.id))
      if (next) {
        picked.push(next.id)
        used.add(next.id)
      }
      if (picked.length >= count) break
    }
    guard += 1
  }

  if (picked.length < count) {
    const synergy = primary.flatMap((m) => SYNERGY[m] ?? [])
    const fillMuscles = [...new Set([...primary, ...synergy])]
    const extras = usable.filter(
      (e) =>
        !used.has(e.id) &&
        (fillMuscles.includes(e.muscle) ||
          e.secondaryMuscles.some((m) => primary.includes(m))),
    ).sort((a, b) => fresh(b) - fresh(a) || Number(isCompound(b)) - Number(isCompound(a)))
    for (const e of extras) {
      picked.push(e.id)
      used.add(e.id)
      if (picked.length >= count) break
    }
  }

  if (minutes >= 90 && !picked.some((id) => getExercise(id)?.muscle === 'core')) {
    const core = usable
      .filter((e) => e.muscle === 'core' && !used.has(e.id))
      .sort((a, b) => fresh(b) - fresh(a))[0]
    if (core) {
      if (picked.length >= count) {
        const drop = [...picked].reverse().find((id) => getExercise(id)?.kind !== 'cardio')
        if (drop) {
          picked.splice(picked.indexOf(drop), 1)
          used.delete(drop)
        }
      }
      picked.push(core.id)
      used.add(core.id)
    }
  }

  if (minutes >= 120 && !picked.some((id) => getExercise(id)?.kind === 'cardio')) {
    const cardio =
      usable.find(
        (e) => e.id === (minutes >= 150 ? 'treadmill-run-10' : 'treadmill-run-5') && fresh(e),
      ) ??
      usable.filter((e) => e.kind === 'cardio' && !used.has(e.id)).sort((a, b) => fresh(b) - fresh(a))[0]
    if (cardio && !used.has(cardio.id)) picked.push(cardio.id)
  }

  return picked.slice(0, Math.max(count, minutes >= 120 ? count + 1 : count))
}

/**
 * 換一套 promise: at least half of the new plan is different from the plan it replaces.
 * Swaps repeated moves for unused ones (same muscle and kind first) until that holds,
 * or until the user's equipment runs out of alternatives.
 */
function enforceVariety(
  ids: string[],
  avoid: readonly string[],
  gear: readonly Gear[],
  focus: MuscleGroup[],
  recent: readonly string[] = [],
): string[] {
  if (!avoid.length) return ids
  const out = [...ids]
  const maxRepeat = Math.floor(out.length / 2)
  const repeats = () => out.filter((id) => avoid.includes(id)).length
  const areas = new Set<MuscleGroup>([...resolveFocus(focus), ...focus.flatMap((m) => SYNERGY[m] ?? [])])
  for (let i = out.length - 1; i >= 0 && repeats() > maxRepeat; i -= 1) {
    if (!avoid.includes(out[i])) continue
    const current = getExercise(out[i])
    if (!current) continue
    const pool = EXERCISES.filter(
      (e) => canDo(e, gear) && !avoid.includes(e.id) && !out.includes(e.id),
    ).sort((a, b) => Number(recent.includes(a.id)) - Number(recent.includes(b.id)))
    const pick =
      pool.find((e) => e.muscle === current.muscle && e.kind === current.kind) ??
      pool.find((e) => e.muscle === current.muscle) ??
      pool.find((e) => areas.has(e.muscle) && e.kind === current.kind) ??
      pool.find((e) => areas.has(e.muscle))
    if (pick) out[i] = pick.id
  }
  return out
}

function varietyNote(ids: string[], avoid: readonly string[]): string {
  if (!avoid.length) return ''
  const changed = ids.filter((id) => !avoid.includes(id)).length
  if (changed * 2 >= ids.length) return `同上一套比，換咗 ${changed}／${ids.length} 個動作。`
  return `同上一套比只換到 ${changed}／${ids.length} 個動作：你揀嘅部位同器材冇咁多其他選擇。`
}

function planTitle(focus: MuscleGroup[], minutes: number): string {
  const isFull =
    focus.includes('full_body') && focus.every((m) => m === 'full_body' || m === 'cardio')
  const names = isFull
    ? focus.includes('cardio')
      ? '全身有氧'
      : '全身'
    : focus
        .filter((m) => m !== 'full_body')
        .map((m) => MUSCLE_LABELS[m])
        .join('')
  const label = names || '全身'
  if (minutes >= 120) return `${Math.round((minutes / 60) * 10) / 10}小時${label}`
  return `今日練${label}`
}

function freshnessWarning(rec: RecoveryMap, focus: MuscleGroup[]): string {
  const tired = resolveFocus(focus).filter((m) => recoveryPercent(rec, m) < 70)
  if (!tired.length) return ''
  return `留意：${tired
    .map((m) => `${MUSCLE_LABELS[m]}（${recoveryPercent(rec, m)}%）`)
    .join('、')}仲未完全恢復，課表會偏可控重量。`
}

function buildCustomPlan(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input: SuggestInput,
): SuggestionResult {
  const minutes = input.minutes && input.minutes > 0 ? input.minutes : TARGET_MINUTES
  const focus = (input.focus ?? []).filter((m) => VALID_MUSCLES.has(m))
  const resolved = focus.length ? focus : (['full_body'] as MuscleGroup[])
  const avoid = input.avoid ?? []
  const recent = input.recent ?? []
  const exerciseIds = enforceVariety(
    pickExerciseIds(resolved, minutes, profile.equipment, avoid, recent),
    avoid,
    profile.equipment,
    resolved,
    recent,
  )
  const rec = recoveryFor(sessions, profile, input)
  const warn = freshnessWarning(rec, resolved)
  const title = planTitle(focus.length ? focus : resolved, minutes)
  const session: WorkoutSession = {
    id: uid('ws'),
    date: localDateKey(),
    title,
    focus: resolved,
    goal: `跟住每個動作嘅示範片做。預計 ${formatMinutes(minutes)}，共 ${exerciseIds.length} 個動作。`,
    estimatedMinutes: minutes,
    exercises: buildPlannedExercises(exerciseIds, sessions, profile, undefined, minutes),
    status: 'planned',
    source: 'ai',
  }

  const reason = [
    `你揀咗${resolved.map((m) => MUSCLE_LABELS[m]).join('、')}，時長 ${formatMinutes(minutes)}。`,
    varietyNote(exerciseIds, avoid),
    minutes >= 120
      ? '長課會分複合動作 → 孤立動作 → 核心／有氧收尾，中間記得飲水。'
      : '複合動作先行，再補孤立同核心。',
    warn,
    gearNote(profile, exerciseIds.length, minutes),
    profile.goal === 'hypertrophy'
      ? '依你嘅增肌目標，組數偏中高、休息 60–90 秒。'
      : profile.goal === 'strength'
        ? '依你嘅力量目標，複合動作優先並略微加重量。'
        : '節奏會偏向代謝與持續輸出。',
    weightNote(sessions, session, profile),
  ]
    .filter(Boolean)
    .join(' ')

  return { session, reason, recoveryNotes: recoveryNotes(rec), source: 'heuristic' }
}

type LlmMove = {
  exerciseId?: string
  sets?: number
  reps?: number
  restSec?: number
  weight?: number
  durationSec?: number
}

/** Moves an LLM chose for a HIIT plan. The app still sets rounds, timing, warm-up and cool-down. */
type HiitPicks = {
  strength?: LlmMove[]
  hiit?: string[]
}

const HIIT_FINISHER_MOVES = 3

/** Rounds of each move in a HIIT-only session. */
function hiitRounds(minutes: number): number {
  return minutes <= 60 ? 4 : 5
}

/**
 * Number of HIIT stations in a HIIT-only session: each round takes a minute, and
 * 5 minutes of warm-up plus at least 3 of cool-down have to fit around them.
 */
function hiitStationCount(minutes: number): number {
  return Math.max(3, Math.min(minutes <= 45 ? 8 : 10, Math.floor((minutes - 8) / hiitRounds(minutes))))
}

/** Rounds of each move in a HIIT finisher after strength work. */
function hiitFinisherRounds(minutes: number): number {
  return minutes <= 30 ? 2 : 3
}

/** Time left for the strength part when HIIT is added as a finisher. */
function strengthMinutesBeforeHiit(minutes: number): number {
  return minutes <= 30 ? minutes - HIIT_FINISHER_MOVES * hiitFinisherRounds(minutes) : Math.max(30, minutes - 15)
}

/**
 * Keep the picked HIIT moves the user can do (in the picked order), fill up from the
 * pool, then swap moves from the replaced plan so at least half are new.
 */
function settleHiitMoves(
  picked: readonly string[],
  candidates: Exercise[],
  count: number,
  avoid: readonly string[],
): Exercise[] {
  const allowed = new Map(candidates.map((e) => [e.id, e]))
  const out: Exercise[] = []
  for (const id of picked) {
    const ex = allowed.get(id)
    if (ex && !out.includes(ex)) out.push(ex)
  }
  for (const ex of candidates) if (out.length < count && !out.includes(ex)) out.push(ex)
  out.splice(count)
  if (avoid.length) {
    const maxRepeat = Math.floor(out.length / 2)
    const repeats = () => out.filter((e) => avoid.includes(e.id)).length
    for (let i = out.length - 1; i >= 0 && repeats() > maxRepeat; i -= 1) {
      if (!avoid.includes(out[i].id)) continue
      const fresh = candidates.find((e) => !avoid.includes(e.id) && !out.includes(e))
      if (fresh) out[i] = fresh
    }
  }
  return out
}

/**
 * HIIT on its own: easy warm-up, then stations of 40 s work / 20 s rest (all rounds
 * of one move before the next), then an easy cool-down for whatever time is left.
 * With other muscles picked: a shorter strength plan for those plus a 3-move HIIT finisher.
 * `picks` carries an LLM's choice of moves; without it the app picks them.
 */
function buildHiitPlan(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input: SuggestInput,
  picks?: HiitPicks,
): SuggestionResult {
  const minutes = input.minutes && input.minutes > 0 ? input.minutes : TARGET_MINUTES
  const gear = profile.equipment
  const avoid = input.avoid ?? []
  const recent = input.recent ?? []
  const others = (input.focus ?? []).filter((m) => m !== 'hiit' && VALID_MUSCLES.has(m))
  const rec = recoveryFor(sessions, profile, input)
  const interval = `每個動作做 ${HIIT_WORK_SEC} 秒、歇 ${HIIT_REST_SEC} 秒`

  let exercises: PlannedExercise[]
  let title: string
  let goal: string
  let reason: string

  if (others.length) {
    const strengthMinutes = strengthMinutesBeforeHiit(minutes)
    const llmStrength = (picks?.strength ?? []).filter((e): e is LlmMove & { exerciseId: string } => {
      const ex = typeof e?.exerciseId === 'string' ? getExercise(e.exerciseId) : undefined
      return Boolean(ex && canDo(ex, gear))
    })
    const llmIds = [...new Set(llmStrength.map((e) => e.exerciseId))].slice(0, targetExerciseCount(strengthMinutes) + 2)
    const strengthIds = enforceVariety(
      llmIds.length >= 2 ? llmIds : pickExerciseIds(others, strengthMinutes, gear, avoid, recent),
      avoid,
      gear,
      others,
      recent,
    )
    const finisher = settleHiitMoves(
      picks?.hiit ?? [],
      hiitCandidates(gear, avoid, recent, strengthIds),
      HIIT_FINISHER_MOVES,
      avoid,
    )
    const rounds = hiitFinisherRounds(minutes)
    const details = llmStrength.filter((e) => strengthIds.includes(e.exerciseId))
    exercises = [
      ...buildPlannedExercises(strengthIds, sessions, profile, details.length ? details : undefined, minutes),
      ...finisher.map((e) => hiitPlanned(e.id, rounds, profile)),
    ]
    title = `${planTitle(others, minutes)} + HIIT`
    goal = `先做${others.map((m) => MUSCLE_LABELS[m]).join('、')}，最後 ${finisher.length} 個 HIIT 動作收尾：${interval}，每個 ${rounds} 輪。`
    reason = [
      `你揀咗${others.map((m) => MUSCLE_LABELS[m]).join('、')}加 HIIT，時長 ${formatMinutes(minutes)}。`,
      'HIIT 放最尾，唔會搶走重量訓練嘅力。計時會自己跑，夠鐘自動轉休息。',
      freshnessWarning(rec, others),
      gearNote(profile, strengthIds.length, strengthMinutes),
      weightNote(sessions, { exercises } as WorkoutSession, profile),
    ]
      .filter(Boolean)
      .join(' ')
  } else {
    const warm = easyCardio(gear)
    const pool = hiitCandidates(gear, avoid, recent, warm ? [warm.id] : [])
    const moves = settleHiitMoves(picks?.hiit ?? [], pool, hiitStationCount(minutes), avoid)
    const rounds = hiitRounds(minutes)
    const blockMin = moves.length * rounds // 1 minute per round (work + rest)
    // Cool-down: easy cardio, a different machine from the warm-up when there is one.
    const cool =
      easyCardio(gear, [...NOT_FOR_COOL_DOWN, ...(warm ? [warm.id] : [])]) ?? easyCardio(gear, NOT_FOR_COOL_DOWN)
    const coolMin = minutes - 5 - blockMin
    exercises = [
      ...(warm ? buildPlannedExercises([warm.id], sessions, profile, [{ exerciseId: warm.id, durationSec: 300 }]) : []),
      ...moves.map((e) => hiitPlanned(e.id, rounds, profile)),
      ...(cool && coolMin >= 3
        ? buildPlannedExercises([cool.id], sessions, profile, [{ exerciseId: cool.id, durationSec: Math.max(300, coolMin * 60) }])
        : []),
    ]
    title = minutes >= 90 ? `${formatMinutes(minutes)} HIIT` : 'HIIT 間歇訓練'
    goal = `${warm ? '熱身 5 分鐘，' : ''}${moves.length} 個動作，${interval}，每個 ${rounds} 輪先轉下一個${cool && coolMin >= 3 ? '，最後慢慢緩和' : ''}。`
    const varied = avoid.length ? moves.filter((e) => !avoid.includes(e.id)).length : 0
    reason = [
      `HIIT ${formatMinutes(minutes)}：間歇約 ${blockMin} 分鐘。計時會自己跑，夠鐘自動轉休息，休息完自動開始下一段。`,
      avoid.length ? `同上一套比，換咗 ${varied}／${moves.length} 個動作。` : '',
      minutes >= 90 ? 'HIIT 做太耐效果會跌，所以多出嚟嘅時間用嚟做低強度有氧。' : '',
      moves.length < 6 ? `你嘅器材得 ${moves.length} 個適合 HIIT 嘅動作，可以喺「有咩器材」加多啲。` : '',
      '跳唔到嘅動作可以撳「換動作」，或者放慢節奏照做。',
    ]
      .filter(Boolean)
      .join(' ')
  }

  const session: WorkoutSession = {
    id: uid('ws'),
    date: localDateKey(),
    title,
    focus: [...others, 'hiit'],
    goal,
    estimatedMinutes: minutes,
    exercises,
    status: 'planned',
    source: 'ai',
  }
  return { session, reason, recoveryNotes: recoveryNotes(rec), source: 'heuristic' }
}

export function suggestWorkoutHeuristic(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input?: SuggestInput,
): SuggestionResult {
  if (input?.focus?.includes('hiit')) {
    return buildHiitPlan(sessions, profile, input)
  }
  if (input?.focus?.length) {
    return buildCustomPlan(sessions, profile, {
      focus: input.focus,
      minutes: input.minutes ?? TARGET_MINUTES,
      avoid: input.avoid,
      recent: input.recent,
      recoveryAdjust: input.recoveryAdjust,
    })
  }

  const rec = recoveryFor(sessions, profile, input)
  const ranked = [...TEMPLATES]
    .map((plan) => ({ plan, score: scorePlan(plan, sessions, rec) }))
    .sort((a, b) => b.score - a.score)

  const best = ranked[0].plan
  const notes = recoveryNotes(rec)
  const minutes = input?.minutes ?? TARGET_MINUTES
  const templateFits = best.exerciseIds.every((id) => {
    const ex = getExercise(id)
    return ex ? canDo(ex, profile.equipment) : false
  })
  const avoid = input?.avoid ?? []
  const recent = input?.recent ?? []
  const exerciseIds = enforceVariety(
    minutes === TARGET_MINUTES && templateFits && !avoid.length
      ? best.exerciseIds
      : pickExerciseIds(best.focus, minutes, profile.equipment, avoid, recent),
    avoid,
    profile.equipment,
    best.focus,
    recent,
  )

  const session: WorkoutSession = {
    id: uid('ws'),
    date: localDateKey(),
    title: minutes >= 120 ? planTitle(best.focus, minutes) : best.title,
    focus: best.focus,
    goal: best.goal,
    estimatedMinutes: minutes,
    exercises: buildPlannedExercises(exerciseIds, sessions, profile, undefined, minutes),
    status: 'planned',
    source: 'ai',
  }

  const last = lastCompleted(sessions)
  const reason = [
    best.reason,
    last
      ? `上次係「${last.title}」，今日轉做「${session.title}」避免重複刺激。`
      : '未有足夠紀錄，先由平衡模板開始。',
    minutes >= 120 ? `呢堂拉長到 ${formatMinutes(minutes)}，會加配件同收尾。` : '',
    varietyNote(exerciseIds, avoid),
    gearNote(profile, exerciseIds.length, minutes),
    profile.goal === 'hypertrophy'
      ? '依你嘅增肌目標，組數偏中高、休息 60–90 秒。'
      : profile.goal === 'strength'
        ? '依你嘅力量目標，複合動作優先並略微加重量。'
        : '節奏會偏向代謝與持續輸出。',
    weightNote(sessions, session, profile),
  ]
    .filter(Boolean)
    .join(' ')

  return { session, reason, recoveryNotes: notes, source: 'heuristic' }
}

/** Sync preview helper (heuristic). Prefer suggestWorkout() for real AI. */
export function suggestWorkout(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input?: SuggestInput,
): SuggestionResult {
  return suggestWorkoutHeuristic(sessions, profile, input)
}

function buildHistoryContext(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input?: SuggestInput,
  opts: { targetCount?: number; catalog?: boolean } = {},
): string {
  const recent = [...sessions]
    .filter((s) => s.status === 'completed' && s.completedAt)
    .sort((a, b) => (b.completedAt! > a.completedAt! ? 1 : -1))
    .slice(0, 8)

  const catalog = (opts.catalog === false ? [] : EXERCISES.filter((e) => canDo(e, profile.equipment))).map((e) => {
    const start = suggestStartWeight(e, profile)
    const load = start != null ? `start ${start}kg` : 'bodyweight'
    return `${e.id} | ${e.nameZh} | ${e.muscle} | ${e.kind} | ${e.equipment} | ${load}`
  }).join('\n')

  const history = recent
    .map((s) => {
      const moves = s.exercises
        .map((e) => {
          const w = e.sets[0]?.actualWeight ?? e.sets[0]?.targetWeight
          return `${e.exerciseId}${w != null ? `@${w}kg` : ''}`
        })
        .join(', ')
      return `- ${s.completedAt?.slice(0, 10)} ${s.title} [${s.focus.join(',')}] :: ${moves}`
    })
    .join('\n')

  const minutes = input?.minutes ?? TARGET_MINUTES
  const wanted = input?.focus?.length ? input.focus.join(', ') : '(let recovery decide)'

  // The name is not needed to plan a session, so it is not sent to the LLM.
  const { name: _name, ...training } = profile
  return `Profile: ${JSON.stringify(training)}
Requested muscles: ${wanted}
Available equipment: ${gearSummary(profile.equipment)}
Requested duration minutes: ${minutes}
Plan being replaced (at least half of the new exercises must be different): ${input?.avoid?.length ? input.avoid.join(', ') : '(none)'}
Used in the last few plans (prefer other moves when they fit): ${input?.recent?.length ? input.recent.join(', ') : '(none)'}
Target exercise count: ${opts.targetCount ?? targetExerciseCount(minutes)}
Recovery notes:
${recoveryNotes(recoveryFor(sessions, profile, input)).join('\n')}
Recent workouts:
${history || '(none)'}${
    catalog
      ? `
Exercise catalog (use ONLY these exerciseId values):
${catalog}`
      : ''
  }`
}

type LlmPlan = {
  title?: string
  focus?: string[]
  goal?: string
  estimatedMinutes?: number
  reason?: string
  exercises?: LlmMove[]
}

type LlmHiitPlan = {
  title?: string
  reason?: string
  hiitExercises?: unknown[]
  strengthExercises?: LlmMove[]
}

function llmModelName(): string | undefined {
  const llm = resolveLlm()
  return llm.kind === 'local' ? undefined : llm.model
}

function llmFailed(fallback: SuggestionResult, err: unknown): SuggestionResult {
  const msg = err instanceof Error ? err.message : 'LLM 失敗'
  return {
    ...fallback,
    reason: `${fallback.reason}\n\n（LLM 不可用：${msg}，已回退本地建議）`,
  }
}

/**
 * HIIT with an LLM: it chooses and orders the moves (and the strength part when other
 * muscles are picked). The app keeps the interval format, rounds, warm-up and cool-down,
 * and drops any move the user's gear can't do.
 */
async function suggestHiitWithLlm(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input: SuggestInput,
  fallback: SuggestionResult,
): Promise<SuggestionResult> {
  const minutes = input.minutes && input.minutes > 0 ? input.minutes : TARGET_MINUTES
  const others = (input.focus ?? []).filter((m) => m !== 'hiit' && VALID_MUSCLES.has(m))
  const pool = hiitCandidates(profile.equipment)
  const hiitCount = Math.min(pool.length, others.length ? HIIT_FINISHER_MOVES : hiitStationCount(minutes))
  const strengthCount = targetExerciseCount(strengthMinutesBeforeHiit(minutes))
  const hiitList = pool.map((e) => `${e.id} | ${e.nameZh} | ${e.muscle} | ${e.equipment}`).join('\n')

  const strengthRules = others.length
    ? `
- strengthExercises: about ${strengthCount} moves for ${others.join(', ')} from the Exercise catalog, done BEFORE the HIIT finisher. Compounds first. 3-4 sets, rest 60-120s.
- ALWAYS set weight (kg) for strength moves whose equipment is barbell, dumbbell, cable, machine or kettlebell. Use the catalog "start Xkg" reference, or beat it when history shows they already lift more. Dumbbell and kettlebell weights are per hand.
- For kind=timed use durationSec, never reps.`
    : ''

  const content = await chatCompletion({
    json: true,
    maxTokens: others.length ? 1600 : 900,
    messages: [
      {
        role: 'system',
        content: `You are GymBuddy. Choose the moves for ONE ${others.length ? 'strength session with a HIIT finisher' : 'HIIT session'}.
The app sets the HIIT timing itself (${HIIT_WORK_SEC}s work / ${HIIT_REST_SEC}s rest, all rounds of one move before the next${others.length ? '' : ', plus an easy warm-up and cool-down'}), so give NO sets, reps or times for HIIT moves.
Return ONLY a JSON object with keys:
title (short Cantonese, must contain "HIIT"), reason (short Cantonese: why these moves and this order),
hiitExercises (array of exerciseId strings, in the order to do them)${others.length ? ',\nstrengthExercises (array of {exerciseId, sets?, reps?, restSec?, weight?, durationSec?})' : ''}.
Rules:
- hiitExercises: exactly ${hiitCount} ids, ONLY from the HIIT move list, no repeats.
- Order HIIT moves so back-to-back moves work different areas (legs, upper body, core, cardio), and avoid two high-impact jumping moves in a row when possible.
- Lean on recovered areas: if legs are tired, favour upper body, core and machine cardio.
- If a plan is being replaced, at least half of hiitExercises must NOT appear in it. Prefer moves not used in the last few plans.${strengthRules}
- Keep JSON valid.`,
      },
      {
        role: 'user',
        content: `Design today's session.\n\n${buildHistoryContext(sessions, profile, input, {
          targetCount: others.length ? strengthCount + hiitCount : hiitCount,
          catalog: others.length > 0,
        })}\nHIIT move list (use ONLY these for hiitExercises):\n${hiitList}`,
      },
    ],
  })

  const parsed = extractJsonObject(content) as LlmHiitPlan
  const hiitIds = (Array.isArray(parsed.hiitExercises) ? parsed.hiitExercises : [])
    .map((x) => (typeof x === 'string' ? x : (x as LlmMove | null)?.exerciseId))
    .filter((id): id is string => typeof id === 'string' && pool.some((e) => e.id === id))

  if (hiitIds.length < Math.min(3, hiitCount)) {
    return { ...fallback, reason: `${fallback.reason}（LLM 回傳唔完整，已用本地建議）` }
  }

  const result = buildHiitPlan(sessions, profile, input, {
    hiit: hiitIds,
    strength: others.length && Array.isArray(parsed.strengthExercises) ? parsed.strengthExercises : undefined,
  })
  const title = typeof parsed.title === 'string' ? parsed.title.trim() : ''
  return {
    ...result,
    session: { ...result.session, title: /hiit/i.test(title) ? title : result.session.title },
    reason: [typeof parsed.reason === 'string' ? parsed.reason.trim() : '', result.reason].filter(Boolean).join(' '),
    source: 'llm',
    model: llmModelName(),
  }
}

export async function suggestWorkoutWithLlm(
  sessions: WorkoutSession[],
  profile: UserProfile,
  input?: SuggestInput,
): Promise<SuggestionResult> {
  if (!hasLlmConfigured()) {
    return suggestWorkoutHeuristic(sessions, profile, input)
  }

  const fallback = suggestWorkoutHeuristic(sessions, profile, input)
  if (input?.focus?.includes('hiit')) {
    try {
      return await suggestHiitWithLlm(sessions, profile, input, fallback)
    } catch (err) {
      return llmFailed(fallback, err)
    }
  }
  const minutes = input?.minutes ?? TARGET_MINUTES
  const count = targetExerciseCount(minutes)

  try {
    const content = await chatCompletion({
      json: true,
      maxTokens: minutes >= 120 ? 2200 : 1600,
      messages: [
        {
          role: 'system',
          content: `You are GymBuddy. Design ONE gym session the user can follow move-by-move.
Return ONLY a JSON object with keys:
title (short Cantonese), focus (array of muscle ids), goal (one Cantonese sentence telling them to follow the demo video),
estimatedMinutes (number), reason (short Cantonese: why this session),
exercises (array of {exerciseId, sets?, reps?, restSec?, weight?, durationSec?}).
Rules:
- Use ONLY exerciseId values from the catalog. The catalog already lists only moves the user's equipment allows; never suggest anything else.
- If a plan is being replaced, at least half of your exerciseIds must NOT appear in it. Prefer entirely new moves.
- Honor requested muscles if provided. Prefer recovered muscles if user asked you to choose.
- estimatedMinutes MUST be ${minutes}.
- Use about ${count} exercises so the session lasts ${minutes} minutes (including rest).
- For 90+ minutes: compounds first, then accessories, finish with core.
- For 120+ minutes: two blocks (A then B), more isolation, and a cardio or core finisher. Mention hydration in goal.
- 3-5 sets for compounds, 2-4 for isolation, rest 60-120s.
- For kind=timed (plank, side plank, holds): use durationSec in seconds, never reps.
- For kind=cardio: one set, durationSec in seconds.
- ALWAYS set weight (kg) for every exercise whose equipment is barbell, dumbbell, cable, machine or kettlebell. Never return reps without a weight for those.
- The catalog gives a "start Xkg" reference sized to this user's body weight and level: use it, or beat it when history shows they already lift more.
- Dumbbell and kettlebell weights are per hand. Barbell weights include the bar.
- Only bodyweight and cardio moves may omit weight.
- Keep JSON valid.`,
        },
        {
          role: 'user',
          content: `Design today's workout.\n\n${buildHistoryContext(sessions, profile, input)}`,
        },
      ],
    })

    const parsed = extractJsonObject(content) as LlmPlan
    const exerciseIds = (parsed.exercises ?? [])
      .map((e) => e.exerciseId)
      .filter((id): id is string => {
        const ex = id ? getExercise(id) : undefined
        return Boolean(ex && canDo(ex, profile.equipment))
      })

    if (exerciseIds.length < 3) {
      return { ...fallback, reason: `${fallback.reason}（LLM 回傳唔完整，已用本地建議）` }
    }

    const focus = (parsed.focus ?? input?.focus ?? [])
      .filter((m): m is MuscleGroup => VALID_MUSCLES.has(m as MuscleGroup))
      .slice(0, 6)

    const avoid = input?.avoid ?? []
    const finalIds = enforceVariety(
      [...new Set(exerciseIds)].slice(0, 16),
      avoid,
      profile.equipment,
      focus.length ? focus : fallback.session.focus,
      input?.recent ?? [],
    )

    const session: WorkoutSession = {
      id: uid('ws'),
      date: localDateKey(),
      title: parsed.title?.trim() || fallback.session.title,
      focus: focus.length ? focus : fallback.session.focus,
      goal: parsed.goal?.trim() || fallback.session.goal,
      estimatedMinutes: minutes,
      exercises: buildPlannedExercises(
        finalIds,
        sessions,
        profile,
        parsed.exercises?.filter(
          (e): e is LlmMove & { exerciseId: string } => Boolean(e.exerciseId && finalIds.includes(e.exerciseId)),
        ),
        minutes,
      ),
      status: 'planned',
      source: 'ai',
    }

    return {
      session,
      reason: [
        parsed.reason?.trim() || fallback.reason,
        varietyNote(finalIds, avoid),
        weightNote(sessions, session, profile),
      ]
        .filter(Boolean)
        .join(' '),
      recoveryNotes: fallback.recoveryNotes,
      source: 'llm',
      model: llmModelName(),
    }
  } catch (err) {
    return llmFailed(fallback, err)
  }
}
