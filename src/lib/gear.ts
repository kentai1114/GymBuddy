import type { Exercise, Gear } from './types'

export const ALL_GEAR: Gear[] = ['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell', 'treadmill', 'bar']

export const GEAR_OPTIONS: Array<{ id: Gear; label: string; hint?: string }> = [
  { id: 'barbell', label: '槓鈴' },
  { id: 'dumbbell', label: '啞鈴' },
  { id: 'cable', label: '繩索機' },
  { id: 'machine', label: '器械', hint: '腿推、坐姿機、單車、划船機' },
  { id: 'kettlebell', label: '壺鈴' },
  { id: 'treadmill', label: '跑步機' },
  { id: 'bar', label: '單槓／雙槓' },
]

export const GEAR_LABELS: Record<Gear, string> = Object.fromEntries(
  GEAR_OPTIONS.map((g) => [g.id, g.label]),
) as Record<Gear, string>

/** Bodyweight moves that still need a pull-up or dip bar. */
const NEEDS_BAR = new Set(['pull-up', 'chin-up', 'hanging-leg-raise', 'chest-dip', 'inverted-row'])

export function requiredGear(ex: Exercise): Gear[] {
  switch (ex.equipment) {
    case 'barbell':
    case 'dumbbell':
    case 'cable':
    case 'machine':
    case 'kettlebell':
    case 'treadmill':
      return [ex.equipment]
    case 'bodyweight':
      return NEEDS_BAR.has(ex.id) ? ['bar'] : []
    default:
      return []
  }
}

export function normalizeGear(raw: unknown): Gear[] {
  if (!Array.isArray(raw)) return [...ALL_GEAR]
  const valid = new Set(ALL_GEAR)
  return ALL_GEAR.filter((g) => raw.includes(g) && valid.has(g))
}

export function canDo(ex: Exercise, gear: readonly Gear[]): boolean {
  return requiredGear(ex).every((g) => gear.includes(g))
}

export function gearSummary(gear: readonly Gear[]): string {
  if (gear.length === ALL_GEAR.length) return '全套器材'
  if (!gear.length) return '只做徒手'
  return gear.map((g) => GEAR_LABELS[g]).join('、') + '＋徒手'
}
