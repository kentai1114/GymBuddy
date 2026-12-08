/** Exercise ids of the last few generated plans, so 換一套 keeps reaching for new moves. */
const KEY = 'gymbuddy-recent-plans-v1'
const KEEP = 3

function load(): string[][] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter(Array.isArray).slice(0, KEEP) : []
  } catch {
    return []
  }
}

export function rememberPlan(exerciseIds: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([exerciseIds, ...load()].slice(0, KEEP)))
  } catch {
    /* ignore */
  }
}

export function recentExerciseIds(): string[] {
  return [...new Set(load().flat())]
}
