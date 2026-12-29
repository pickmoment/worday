import { useCallback, useEffect, useMemo, useState } from 'react'
import { addDays, addMonths, isDateKey, monthKey, todayKey } from '../domain/dates'
import { recordedMonthDate } from '../domain/diary'
import type { DiaryData, View } from '../domain/types'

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
  const navigate = useCallback(
    (next: string, target: View) => {
      if (!isDateKey(next) || next < '0001-01-01' || next > '9998-12-31') return
      const useDate = target === 'years' && next > today ? today : next
      const hash = '#/' + target + '/' + useDate
      if (location.hash !== hash) history.pushState(null, '', hash)
      setRoute({ date: useDate, view: target })
    },
    [today],
  )
  const move = useCallback(
    (delta: number, entries: DiaryData['entries']) => {
      if (view === 'month') {
        const month = monthKey(addMonths(date, delta))
        navigate(month === monthKey(today) ? today : recordedMonthDate(month, entries), view)
      } else navigate(addDays(date, delta * (view === 'week' ? 7 : 1)), view)
    },
    [date, view, navigate, today],
  )
  const last = view === 'years' ? date >= today : date >= '9998-12-31'
  return useMemo(
    () => ({ today, date, view, navigate, move, last }),
    [today, date, view, navigate, move, last],
  )
}
