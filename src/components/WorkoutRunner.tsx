import { useEffect, useMemo, useRef, useState } from 'react'
import { differenceInSeconds, parseISO } from 'date-fns'
import { Check, ListOrdered, MoreHorizontal, SkipForward, X } from 'lucide-react'
import { useWorkout } from '@/context/WorkoutContext'
import { getExercise } from '@/data/exercises'
import { ExerciseHero, ExerciseActions } from '@/components/ExerciseSheet'
import { HowTo } from '@/components/HowTo'
import { SetsTable } from '@/components/SetsTable'
import { HoldTimer } from '@/components/HoldTimer'
import { SwapSheet } from '@/components/SwapSheet'
import { PlanEditor } from '@/components/PlanEditor'
import { formatSeconds, sessionProgress } from '@/lib/utils'
import type { PlannedSet, WorkoutSession } from '@/lib/types'
import { holdScreenAwake, primeSound, signalDone } from '@/lib/alert'

export function WorkoutRunner({ session }: { session: WorkoutSession }) {
  const { completeSet, finishSession, updateSet, replaceExercise, addSet, updatePlanned } = useWorkout()
  const [swapOpen, setSwapOpen] = useState(false)
  const [howTo, setHowTo] = useState(false)
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState(false)
  const [restEndAt, setRestEndAt] = useState<number | null>(null)

  const flat = useMemo(
    () =>
      session.exercises.flatMap((ex, exIndex) =>
        ex.sets.map((set, setIndex) => ({
          ex,
          set,
          exIndex,
          setIndex,
          key: `${ex.id}-${set.id}`,
        })),
      ),
    [session],
  )

  const currentIndex = flat.findIndex((item) => !item.set.completed)
  const current = currentIndex >= 0 ? flat[currentIndex] : null
  const currentExercise = current ? getExercise(current.ex.exerciseId) : undefined
  const usesTimer = current?.ex.kind === 'cardio' || current?.ex.kind === 'timed'

  const [holdLeft, setHoldLeft] = useState(0)
  const [holdRunning, setHoldRunning] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const restLeft = restEndAt ? Math.max(0, Math.ceil((restEndAt - now) / 1000)) : 0
  const resting = restLeft > 0

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), resting ? 200 : 1000)
    return () => window.clearInterval(t)
  }, [resting])

  const elapsed = session.startedAt
    ? Math.max(0, differenceInSeconds(new Date(now), parseISO(session.startedAt)))
    : 0

  useEffect(() => {
    setHoldRunning(false)
    setHowTo(false)
    setSwapOpen(false)
    if (current && (current.ex.kind === 'cardio' || current.ex.kind === 'timed')) {
      setHoldLeft(current.set.targetDurationSec ?? (current.ex.kind === 'cardio' ? 300 : 45))
    }
  }, [current?.key])

  useEffect(() => holdScreenAwake(), [])

  const hiit = Boolean(current?.ex.hiit)

  useEffect(() => {
    if (restEndAt && restLeft <= 0) {
      signalDone()
      setRestEndAt(null)
      // HIIT: the next interval starts as soon as the rest is over.
      if (hiit) setHoldRunning(true)
    }
  }, [restEndAt, restLeft, hiit])

  // Beep when a timed hold or cardio countdown reaches zero; a HIIT interval also
  // finishes itself so the rest starts without a tap.
  const prevHold = useRef(holdLeft)
  const autoFinish = useRef(false)
  useEffect(() => {
    if (prevHold.current > 0 && holdLeft === 0) {
      signalDone()
      if (hiit) autoFinish.current = true
    }
    prevHold.current = holdLeft
  }, [holdLeft, hiit])

  useEffect(() => {
    if (!holdRunning || holdLeft <= 0) return
    const t = window.setInterval(() => {
      setHoldLeft((v) => {
        if (v <= 1) {
          setHoldRunning(false)
          return 0
        }
        return v - 1
      })
    }, 1000)
    return () => window.clearInterval(t)
  }, [holdRunning, holdLeft])

  const patchSet = (setId: string, patch: Partial<PlannedSet>) => {
    if (!current) return
    updateSet(session.id, current.ex.id, setId, patch)
  }

  const skipRest = () => {
    setRestEndAt(null)
    if (hiit) setHoldRunning(true)
  }

  const onCompleteSet = () => {
    if (!current || resting) return
    primeSound()

    if (usesTimer) {
      const target = current.set.targetDurationSec ?? 45
      const done = holdLeft <= 0 ? target : target - holdLeft
      completeSet(session.id, current.ex.id, current.set.id, {
        actualDurationSec: Math.max(done, 1),
        actualReps: current.set.targetReps,
        actualWeight: current.set.targetWeight,
      })
    } else {
      completeSet(session.id, current.ex.id, current.set.id, {
        actualReps: current.set.targetReps,
        actualWeight: current.set.targetWeight,
      })
    }

    const hasMore = currentIndex + 1 < flat.length
    if (!hasMore) {
      finishSession(session.id)
      return
    }

    const rest = current.ex.restSec || 60
    const t = Date.now()
    setNow(t)
    setRestEndAt(t + rest * 1000)
  }

  useEffect(() => {
    if (!autoFinish.current) return
    autoFinish.current = false
    onCompleteSet()
  })

  const progress = sessionProgress(session)
  const holdTotal = current?.set.targetDurationSec ?? 45

  if (!current || !currentExercise) {
    return (
      <section className="panel empty">
        <h3>搞掂</h3>
        <p>今日訓練已紀錄。</p>
      </section>
    )
  }

  return (
    <div className="lift-page">
      <ExerciseHero
        exercise={currentExercise}
        kicker={`${current.exIndex + 1}/${session.exercises.length} · ${formatSeconds(elapsed)}`}
        howToOpen={howTo}
        onToggleHowTo={() => setHowTo((v) => !v)}
      />
      <div className="lift-tools">
        <div className="progress-bar">
          <span style={{ width: `${progress}%` }} />
        </div>
        <button type="button" className="icon-btn" onClick={() => setMenu((v) => !v)} aria-label="更多">
          {menu ? <X size={18} /> : <MoreHorizontal size={18} />}
        </button>
      </div>
      {menu && (
        <div className="lift-menu">
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => {
              setEditing(true)
              setMenu(false)
            }}
          >
            <ListOrdered size={16} />
            編輯課表（加、刪、調次序）
          </button>
          <button type="button" className="btn btn-danger btn-block" onClick={() => finishSession(session.id)}>
            結束訓練
          </button>
        </div>
      )}
      {howTo && <HowTo exercise={currentExercise} />}
      <ExerciseActions
        restSec={current.ex.kind === 'cardio' ? undefined : current.ex.restSec}
        onRest={(sec) => updatePlanned(session.id, current.ex.id, { restSec: sec })}
        onReplace={() => setSwapOpen((v) => !v)}
      />
      {swapOpen && (
        <SwapSheet
          currentId={current.ex.exerciseId}
          onClose={() => setSwapOpen(false)}
          onPick={(id) => {
            replaceExercise(session.id, current.ex.id, id)
            setSwapOpen(false)
            skipRest()
          }}
        />
      )}
      <div className="sheet-sets">
        <SetsTable
          pe={current.ex}
          highlightSetId={current.set.id}
          onPatch={(setId, patch) => patchSet(setId, patch)}
          onAddSet={() => addSet(session.id, current.ex.id)}
          onCurrentDuration={usesTimer ? setHoldLeft : undefined}
        />
        {usesTimer && (
          <HoldTimer
            left={holdLeft}
            total={holdTotal}
            running={holdRunning}
            onToggle={() => {
              primeSound()
              if (holdLeft <= 0) setHoldLeft(holdTotal)
              setHoldRunning((v) => !v)
            }}
          />
        )}
      </div>

      {editing && (
        <div className="sheet-root">
          <button type="button" className="sheet-backdrop" onClick={() => setEditing(false)} aria-label="關閉" />
          <section className="sheet-card sheet-card-compact plan-edit-sheet">
            <div className="row space-between" style={{ marginBottom: 6 }}>
              <h3>編輯課表</h3>
              <button type="button" className="chip active" onClick={() => setEditing(false)}>
                <Check size={14} />
                完成
              </button>
            </div>
            <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.82rem' }}>
              做咗嘅動作會保留喺紀錄度，唔可以刪。
            </p>
            <PlanEditor session={session} />
          </section>
        </div>
      )}

      {resting && (
        <section className="rest-overlay">
          <p className="eyebrow">休息</p>
          <strong>{formatSeconds(restLeft)}</strong>
          <p className="muted">
            {hiit
              ? `下一段 · ${currentExercise.nameZh} · 第 ${current.setIndex + 1}/${current.ex.sets.length} 輪 · 自動開始`
              : `下一組 · ${currentExercise.nameZh} · 第 ${current.setIndex + 1} 組`}
          </p>
          <button type="button" className="btn btn-ghost" onClick={skipRest}>
            <SkipForward size={16} /> 跳過休息
          </button>
        </section>
      )}

      <div className="sticky-cta lift-cta">
        <button
          type="button"
          className="btn btn-primary btn-block display-btn"
          onClick={onCompleteSet}
          disabled={resting}
        >
          <Check size={18} />
          {usesTimer ? '完成呢段' : '完成呢組'}
        </button>
      </div>
    </div>
  )
}
