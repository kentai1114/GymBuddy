export const KG_PER_LB = 0.45359237

/** kg → lb, snapped to `step` lb (5 by default; 0.5 for showing what someone typed). */
export function kgToLb(kg: number, step = 5): number {
  const lb = kg / KG_PER_LB
  if (step <= 0) return Math.round(lb)
  const snapped = Math.round(lb / step) * step
  return Number.isInteger(snapped) ? snapped : Math.round(snapped * 10) / 10
}

export function lbToKg(lb: number): number {
  return Math.round(lb * KG_PER_LB * 10000) / 10000
}

/** Loads are stored in kg but shown in lb, to the nearest half pound. */
export function displayLb(kg: number): number {
  return kgToLb(kg, 0.5)
}

export function formatLb(kg?: number): string {
  if (kg == null) return 'lb'
  return `${displayLb(kg)} lb`
}

export function formatVolumeLb(kg: number): string {
  return `${Math.round(kg / KG_PER_LB).toLocaleString()} lb`
}
