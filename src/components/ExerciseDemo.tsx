import { useEffect, useRef, useState } from 'react'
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
  const poster = demoPosterUrl(exerciseId)
  const ref = useRef<HTMLVideoElement>(null)
  const [broken, setBroken] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    setBroken(false)
  }, [src])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReduceMotion(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  // iPhone Safari only autoplays when the `muted` and `playsinline` *attributes* exist
  // (React sets `muted` as a property only), and it pauses videos when the tab is hidden.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.defaultMuted = true
    v.muted = true
    v.setAttribute('muted', '')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', '')
    if (reduceMotion) return
    const play = () => {
      if (document.visibilityState === 'visible') void v.play().catch(() => {})
    }
    play()
    document.addEventListener('visibilitychange', play)
    return () => document.removeEventListener('visibilitychange', play)
  }, [src, reduceMotion, broken])

  // Lists show a still frame only: a plan of 8–14 rows would otherwise download every clip.
  if (size === 'thumb' && !broken) {
    return (
      <img
        className={`ex-demo size-${size}`}
        src={poster}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
      />
    )
  }

  if (!src || broken) {
    return (
      <span className={`ex-demo ex-demo-empty size-${size}`} aria-hidden>
        <Dumbbell size={size === 'thumb' ? 18 : 32} />
      </span>
    )
  }

  // The poster (a still of the clip) shows straight away, even if the phone won't autoplay.
  return (
    <video
      ref={ref}
      key={src}
      className={`ex-demo size-${size}`}
      src={src}
      poster={poster}
      preload="auto"
      autoPlay={!reduceMotion}
      muted
      loop
      playsInline
      aria-hidden
      onError={() => setBroken(true)}
    />
  )
}
