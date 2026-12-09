import { useEffect, useRef, useState } from 'react'
import { Dumbbell, Play } from 'lucide-react'
import { demoFigureUrl, demoPosterUrl, demoVideoUrl } from '@/lib/demo-videos'

export function ExerciseDemo({
  exerciseId,
  size = 'thumb',
}: {
  exerciseId: string
  size?: 'thumb' | 'wide' | 'hero'
}) {
  const src = demoVideoUrl(exerciseId)
  const figure = demoFigureUrl(exerciseId)
  const poster = demoPosterUrl(exerciseId)
  const ref = useRef<HTMLVideoElement>(null)
  const [broken, setBroken] = useState(false)
  /** Paused by the phone (Low Power Mode blocks autoplay) or by a tap. */
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    setBroken(false)
    setPaused(false)
  }, [src])

  // iPhone Safari only autoplays when the `muted` and `playsinline` *attributes* exist
  // (React sets `muted` as a property only), and it pauses videos when the tab is hidden.
  // Demo clips are short, silent and the main content, so they play even with Reduce Motion;
  // a tap pauses them.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.defaultMuted = true
    v.muted = true
    v.setAttribute('muted', '')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', '')
    let userPaused = false
    const play = () => {
      if (userPaused || document.visibilityState !== 'visible') return
      v.play().catch(() => setPaused(true))
    }
    const onPause = () => {
      if (!v.ended) setPaused(true)
    }
    const onPlaying = () => setPaused(false)
    const onUserPause = () => {
      userPaused = true
    }
    v.addEventListener('pause', onPause)
    v.addEventListener('playing', onPlaying)
    v.addEventListener('gymbuddy-user-pause', onUserPause)
    play()
    document.addEventListener('visibilitychange', play)
    return () => {
      v.removeEventListener('pause', onPause)
      v.removeEventListener('playing', onPlaying)
      v.removeEventListener('gymbuddy-user-pause', onUserPause)
      document.removeEventListener('visibilitychange', play)
    }
  }, [src, broken])

  const toggle = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) {
      void v.play().catch(() => {})
    } else {
      v.dispatchEvent(new Event('gymbuddy-user-pause'))
      v.pause()
    }
  }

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

  // Drawn figure: an animated SVG, so it loops without any video controls.
  if (figure && !broken) {
    return <img className={`ex-demo size-${size}`} src={figure} alt="" onError={() => setBroken(true)} />
  }

  if (!src || broken) {
    return (
      <span className={`ex-demo ex-demo-empty size-${size}`} aria-hidden>
        <Dumbbell size={size === 'thumb' ? 18 : 32} />
      </span>
    )
  }

  // The poster (a still of the clip) shows straight away, even before the clip plays.
  return (
    <span className={`ex-demo-wrap size-${size}`}>
      <video
        ref={ref}
        key={src}
        className={`ex-demo size-${size}`}
        src={src}
        poster={poster}
        preload="auto"
        autoPlay
        muted
        loop
        playsInline
        aria-hidden
        onClick={toggle}
        onError={() => setBroken(true)}
      />
      {paused && (
        <button type="button" className="ex-demo-play" onClick={toggle} aria-label="播放示範">
          <Play size={22} fill="currentColor" />
        </button>
      )}
    </span>
  )
}
