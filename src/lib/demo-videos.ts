/**
 * Exercise demo clips. Files live in public/demos (see public/demos/SOURCE.txt).
 * Every exercise in the catalogue has a clip, or a drawn figure when no free clip exists.
 *
 * Note: openGym's exercise animations are licensed by Gym visual for openGym
 * only, so none of them are used here.
 */

/** Same-movement clips from namnq/workout-free-videos v2.0.0 (CC0). */
const DEMO_SLUG: Record<string, string> = {
  'db-bench': 'dumbbell-bench-press',
  'chest-dip': 'chest-dip',
  'close-grip-bench': 'close-grip-bench-press',
  ohp: 'military-press',
  'lateral-raise': 'dumbbell-lateral-raise',
  shrug: 'dumbbell-shrug',
  'barbell-curl': 'standing-barbell-curl',
  'skull-crusher': 'ez-bar-skullcrusher',
  'seated-row': 'seated-cable-row',
  'barbell-row': 'bent-over-row',
  'lat-pulldown': 'lat-pull-down',
  'pull-up': 'wide-grip-pull-up',
  'straight-arm-pulldown': 'straight-arm-lat-pull-down',
  'hip-thrust': 'barbell-hip-thrust',
  squat: 'barbell-back-squat',
  'leg-press': 'leg-press',
  'calf-raise': 'standing-machine-calf-raise',
  'seated-calf': 'seated-calf-raise',
  'good-morning': 'good-mornings',
  'lying-leg-raise': 'lying-floor-leg-raise',

  // Close variants from the same CC0 set (same movement, different setup).
  rdl: 'stiff-leg-deadlift',
  't-bar-row': 'machine-t-bar-row',
  'rear-delt-fly': 'bent-over-low-pulley-rear-delt-fly',

  'incline-bench-press': 'incline-bench-press',
  'back-extension': 'hyperextension',
  superman: 'superman',
  'upright-row': 'barbell-upright-row',
  'barbell-shrug': 'barbell-shrug',
  'incline-db-curl': 'incline-dumbbell-curl',
  'reverse-curl': 'reverse-grip-barbell-curl',
  'wrist-curl': 'seated-barbell-wrist-curl',
  'hack-squat': 'machine-hack-squat',
  'seated-leg-curl': 'seated-leg-curl',
  'hip-adduction': 'hip-adduction-machine',
  'leg-press-calf': '45-degree-leg-press-calf-raise',
  'nordic-curl': 'nordic-hamstring-curl',
  'sit-up': 'sit-up',
  'cable-chop': 'tall-kneeling-cable-chop',
}

/**
 * Two-photo loops built from yuhonas/free-exercise-db (Unlicense / public domain).
 * Files live in public/demos/stills.
 */
const STILL_SLUG: Record<string, string> = {
  'bench-press': 'barbell-bench-press-medium-grip',
  'incline-db-press': 'incline-dumbbell-press',
  'cable-fly': 'cable-crossover',
  'face-pull': 'face-pull',
  'triceps-pushdown': 'triceps-pushdown',
  'walking-lunge': 'dumbbell-lunges',
  plank: 'plank',
  'hanging-leg-raise': 'hanging-leg-raise',
  'treadmill-run-5': 'running-treadmill',
  'treadmill-run-10': 'running-treadmill',
  'bike-intervals': 'bicycling-stationary',
  'kettlebell-swing': 'one-arm-kettlebell-swings',
  'push-up': 'pushups',
  deadlift: 'barbell-deadlift',
  'db-shoulder-press': 'dumbbell-shoulder-press',
  'hammer-curl': 'hammer-curls',
  'overhead-triceps': 'standing-dumbbell-triceps-extension',
  'leg-curl': 'lying-leg-curls',
  'leg-extension': 'leg-extensions',
  'bulgarian-split': 'split-squat-with-dumbbells',
  'cable-crunch': 'cable-crunch',
  'russian-twist': 'russian-twist',
  rower: 'rowing-stationary',
  'farmer-carry': 'farmers-walk',
  'machine-chest-press': 'machine-bench-press',
  'assisted-pull-up': 'band-assisted-pull-up',
  'inverted-row': 'inverted-row',
  'db-row': 'one-arm-dumbbell-row',
  'machine-shoulder-press': 'machine-shoulder-military-press',
  'goblet-squat': 'goblet-squat',
  'box-squat': 'box-squat',
  'glute-bridge': 'butt-lift-bridge',
  'side-plank': 'side-bridge',
  'dead-bug': 'dead-bug',
  'reverse-lunge': 'dumbbell-rear-lunge',
  'tricep-kickback': 'tricep-dumbbell-kickback',
  'jump-rope': 'rope-jumping',
  'pec-deck': 'butterfly',
  'decline-db-press': 'decline-dumbbell-bench-press',
  'chin-up': 'chin-up',
  'front-raise': 'front-dumbbell-raise',
  'arnold-press': 'arnold-dumbbell-press',
  'preacher-curl': 'one-arm-dumbbell-preacher-curl',
  'concentration-curl': 'concentration-curls',
  'front-squat': 'front-squat-clean-grip',
  'step-up': 'dumbbell-step-ups',
  'hip-abduction': 'thigh-abductor',
  'bicycle-crunch': 'air-bike',
  crunch: 'crunches',
  'mountain-climber': 'mountain-climbers',
  'incline-walk': 'walking-treadmill',
  elliptical: 'elliptical-trainer',

  // Newer exercises: file named after the exercise id.
  'decline-bench-press': 'decline-bench-press',
  'db-fly': 'db-fly',
  'incline-db-fly': 'incline-db-fly',
  'low-cable-fly': 'low-cable-fly',
  'db-pullover': 'db-pullover',
  'smith-bench': 'smith-bench',
  'incline-push-up': 'incline-push-up',
  'decline-push-up': 'decline-push-up',
  'vbar-pulldown': 'vbar-pulldown',
  'reverse-grip-pulldown': 'reverse-grip-pulldown',
  'db-bent-row': 'db-bent-row',
  'single-arm-cable-row': 'single-arm-cable-row',
  'reverse-grip-row': 'reverse-grip-row',
  'rack-pull': 'rack-pull',
  'kb-row': 'kb-row',
  'cable-lateral-raise': 'cable-lateral-raise',
  'cable-front-raise': 'cable-front-raise',
  'reverse-pec-deck': 'reverse-pec-deck',
  'kb-press': 'kb-press',
  'db-curl': 'db-curl',
  'ez-bar-curl': 'ez-bar-curl',
  'cable-curl': 'cable-curl',
  'rope-pushdown': 'rope-pushdown',
  'cable-overhead-triceps': 'cable-overhead-triceps',
  'db-skull-crusher': 'db-skull-crusher',
  'bench-dip': 'bench-dip',
  'tricep-dip': 'tricep-dip',
  'barbell-lunge': 'barbell-lunge',
  'db-squat': 'db-squat',
  'bodyweight-squat': 'bodyweight-squat',
  'jump-squat': 'jump-squat',
  'smith-squat': 'smith-squat',
  'db-rdl': 'db-rdl',
  'sumo-deadlift': 'sumo-deadlift',
  'kb-single-leg-deadlift': 'kb-single-leg-deadlift',
  'single-leg-bridge': 'single-leg-bridge',
  'glute-kickback': 'glute-kickback',
  'cable-pull-through': 'cable-pull-through',
  'db-calf-raise': 'db-calf-raise',
  'reverse-crunch': 'reverse-crunch',
  'ab-machine': 'ab-machine',
  'ab-rollout': 'ab-rollout',
  'pallof-press': 'pallof-press',
  'db-side-bend': 'db-side-bend',
  'stair-climber': 'stair-climber',
  'star-jump': 'star-jump',
  'kb-thruster': 'kb-thruster',
}

/**
 * Moves with no free clip: looping stick figures drawn by scripts/make_figure_demos.py
 * (public/demos/figures/<exercise id>.svg).
 */
const FIGURES = new Set(['jumping-jack', 'high-knees'])

export function demoFigureUrl(exerciseId: string): string | undefined {
  return FIGURES.has(exerciseId) ? `${import.meta.env.BASE_URL}demos/figures/${exerciseId}.svg` : undefined
}

export function demoVideoUrl(exerciseId: string): string | undefined {
  const base = `${import.meta.env.BASE_URL}demos/`
  const slug = DEMO_SLUG[exerciseId]
  if (slug) return `${base}${slug}.mp4`
  const still = STILL_SLUG[exerciseId]
  if (still) return `${base}stills/${still}.mp4`
  return undefined
}

/** Still frame for lists and as the video poster (public/demos/posters/<exercise id>.jpg). */
export function demoPosterUrl(exerciseId: string): string {
  return `${import.meta.env.BASE_URL}demos/posters/${exerciseId}.jpg`
}
