import { Outlet } from 'react-router-dom'
import { format } from 'date-fns'
import { zhTW } from 'date-fns/locale'
import { BottomNav } from './BottomNav'
import { useWorkout } from '@/context/WorkoutContext'

/** App icon and name, shown at the top of each page and on the login screen. */
export function BrandMark() {
  return (
    <p className="brand-mark">
      <img className="brand-icon" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" />
      GymBuddy
    </p>
  )
}

export function AppHeader() {
  return (
    <header className="app-header">
      <BrandMark />
      <p className="page-kicker">{format(new Date(), 'M月d日 EEEE', { locale: zhTW })}</p>
    </header>
  )
}

export function Layout() {
  const { todaySession } = useWorkout()
  const lifting = todaySession?.status === 'in_progress'
  return (
    <div className={`app-shell${lifting ? ' lifting' : ''}`}>
      <Outlet />
      {!lifting && <BottomNav />}
    </div>
  )
}
