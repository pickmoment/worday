import { useEffect, useState } from 'react'
import { addDays, addMonths, isDateKey, monthKey, selectMonthDate, todayKey } from '../domain/dates'
import type { View } from '../domain/types'

function route(today: string): { date: string; view: View } {
  const parts = /^#\/(day|week|month|years|future)\/(.+)$/.exec(location.hash)
  return parts && isDateKey(parts[2]) && parts[2] <= '9998-12-31' && parts[2] >= '0001-01-01'
    ? { date: parts[2], view: parts[1] as View }
    : { date: today, view: 'day' }
}

export function useNavigation() {
  const [today, setToday] = useState(() => todayKey())
  const [{ date, view }, setRoute] = useState(() => route(today))
  useEffect(() => {
    const onHash = () => setRoute(route(todayKey()))
    const checkDay = () => setToday(todayKey())
    window.addEventListener('hashchange', onHash)
    document.addEventListener('visibilitychange', checkDay)
    const timer = setInterval(checkDay, 30000)
    return () => {
      window.removeEventListener('hashchange', onHash)
      document.removeEventListener('visibilitychange', checkDay)
      clearInterval(timer)
    }
  }, [])
  function navigate(next: string, target: View) {
    if (!isDateKey(next) || next < '0001-01-01' || next > '9998-12-31') return
    const useDate = target === 'years' && next > today ? today : next
    const hash = '#/' + target + '/' + useDate
    if (location.hash !== hash) history.pushState(null, '', hash)
    setRoute({ date: useDate, view: target })
  }
  function move(delta: number, keys: string[]) {
    if (view === 'month') {
      const month = monthKey(addMonths(date, delta))
      navigate(month === monthKey(today) ? today : selectMonthDate(month, keys, month + '-31'), view)
    } else navigate(addDays(date, delta * (view === 'week' ? 7 : 1)), view)
  }
  const last = view === 'years' ? date >= today : date >= '9998-12-31'
  return { today, date, view, navigate, move, last }
}
