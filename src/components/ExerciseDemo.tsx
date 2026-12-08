import { useEffect, useState } from 'react'
import { Dumbbell } from 'lucide-react'
import { demoPosterUrl, demoVideoUrl } from '@/lib/demo-videos'

export function ExerciseDemo({
  exerciseId,
  size = 'thumb',
}: {
  exerciseId: string
  size?: 'thumb' | 'wide' | 'hero'
}) {
  const src = demoVideoUrl(exerciseId)
  const [broken, setBroken] = useState(false)
  const [ready, setReady] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    setBroken(false)
    setReady(false)
  }, [src])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReduceMotion(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  // Lists show a still frame only: a plan of 8–14 rows would otherwise download every clip.
  if (size === 'thumb' && !broken) {
    return (
      <img
        className={`ex-demo size-${size} ready`}
        src={demoPosterUrl(exerciseId)}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
      />
    )
  }

  if (!src || broken) {
    return (
      <span className={`ex-demo ex-demo-empty ready size-${size}`} aria-hidden>
        <Dumbbell size={size === 'thumb' ? 18 : 32} />
      </span>
    )
  }

  return (
    <video
      key={src}
      className={`ex-demo size-${size}${ready ? ' ready' : ''}`}
      src={src}
      poster={demoPosterUrl(exerciseId)}
      preload="auto"
      onLoadedData={() => setReady(true)}
      autoPlay={!reduceMotion}
      muted
      loop
      playsInline
      aria-hidden
      onError={() => setBroken(true)}
    />
  )
}
