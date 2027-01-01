import { type MouseEvent, lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Undo2, Redo2 } from 'lucide-react'
import { weekDates, monthKey } from '../domain/dates'
import type { Direction } from '../domain/editHistory'
import { useDiary } from '../storage/useDiary'
import DayView from '../features/day/DayView'
import { displayWord, draftText } from '../domain/bullets'
import { Dialog } from '../ui/Dialog'
import { Period, TopBar } from './TopBar'
import { useNavigation } from './useNavigation'
import { useCloudSync } from '../features/backup/useCloudSync'

const YearsView = lazy(() => import('../features/calendar/YearsView'))
const FutureLog = lazy(() => import('../features/calendar/FutureLog'))
const MonthView = lazy(() => import('../features/calendar/MonthView'))
const WeekView = lazy(() => import('../features/calendar/WeekView'))
const GoalEditor = lazy(() => import('../features/goals/GoalEditor'))
const Settings = lazy(() => import('../features/settings/Settings'))
const JournalIndex = lazy(() => import('../features/index/JournalIndex'))

// Release only the activated control, before any action can focus an editor.
function releasePointerFocus(event: MouseEvent) {
  if (event.detail === 0 || !(event.target instanceof Element)) return
  const control = event.target.closest<HTMLElement>('button, summary, a[href], input[type="checkbox"]')
  if (control === document.activeElement) control?.blur()
}

export function App() {
  const nav = useNavigation()
  const store = useDiary()
  const sync = useCloudSync(store)
  const [revision, resetEditor] = useState(0)
  const [panel, open] = useState('')
  const [destination, jump] = useState<{ day: string; id: string; keyboard: boolean }>()
  const [copyMessage, showCopy] = useState('')
  const { data, update, loading, saving, error, conflict } = store
  const { date, today, view, navigate } = nav
  const heading = useMemo(() => <Period nav={nav} entries={data.entries} />, [nav, data.entries])
  const props = {
    date,
    today,
    view,
    navigate,
    data,
    update,
    editGoal: open,
    heading,
  }
  const { step, history } = store
  const canUndo = !error && history.position > 0
  const canRedo = !error && history.position < history.edits.length
  function applyHistory(direction: Direction) {
    const edit = step(direction)
    if (!edit) return
    const day = edit.entries.at(-1)?.key
    const month = edit.goals[0]?.key ?? edit.books[0]?.key
    if (view === 'week') {
      const days = weekDates(date)
      if (edit.entries.some((row) => days.includes(row.key)) || month === monthKey(days[0])) return
    }
    if (view === 'future') return
    if (month) {
      if (date.slice(0, 7) !== month && !edit.entries.some((row) => row.key === date))
        navigate(month + '-01', 'month')
    } else if (day && !edit.entries.some((row) => row.key === date)) {
      navigate(day, view)
    }
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        panel ||
        document.querySelector('dialog[open]') ||
        event.isComposing ||
        event.defaultPrevented ||
        event.altKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.code !== 'KeyZ'
      )
        return
      if (event.shiftKey ? !canRedo : !canUndo) return
      const active = document.activeElement
      if (active instanceof HTMLInputElement || active?.closest('[contenteditable=true]')) return
      if (active instanceof HTMLTextAreaElement) {
        if (active.id === 'diary-draft') {
          if (active.value) return
        } else if (active.dataset.unchanged === 'true') active.blur()
        else return
      }
      event.preventDefault()
      applyHistory(event.shiftKey ? 'redo' : 'undo')
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })
  const historyButtons = (
    <>
      <button
        type="button"
        className="history-action"
        aria-label="실행취소"
        disabled={!canUndo}
        aria-hidden={!canUndo}
        onClick={() => applyHistory('undo')}
      >
        <Undo2 size={19} strokeWidth={1.65} />
      </button>
      <button
        type="button"
        className="history-action"
        aria-label="다시실행"
        disabled={!canRedo}
        aria-hidden={!canRedo}
        onClick={() => applyHistory('redo')}
      >
        <Redo2 size={19} strokeWidth={1.65} />
      </button>
    </>
  )
  const close = () => open('')
  useEffect(() => {
    if (!destination || view !== 'day' || destination.day !== date) return
    const row = Array.from(document.querySelectorAll<HTMLElement>('.paper-lines [data-line]')).find(
      (el) => el.dataset.line === destination.id,
    )
    row?.scrollIntoView({ block: 'center' })
    if (destination.keyboard)
      row?.querySelector<HTMLButtonElement>('.log-text')?.focus({ preventScroll: true })
    row?.classList.add('found-line')
    row?.addEventListener('animationend', () => row.classList.remove('found-line'), { once: true })
    jump(undefined)
  }, [destination, date, view])
  const {
    needRefresh: [updateReady],
    updateServiceWorker,
  } = useRegisterSW()
  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme
  }, [data.settings.theme])
  useEffect(() => {
    if (!saving && (!error || !store.ready)) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving, error, store.ready])

  async function copyText() {
    try {
      const values = [
        ...(data.entries[date]?.words.map(displayWord) ?? []),
        draftText(store.drafts[date] ?? ''),
      ]
      await navigator.clipboard.writeText(values.filter(Boolean).join('\n'))
      showCopy('복사했어요.')
    } catch {
      showCopy('클립보드 권한을 확인해 주세요.')
    }
  }

  const fallback = (
    <div className="wait" role="status">
      불러오는 중…
    </div>
  )
  if (loading) return fallback
  if (!store.ready)
    return (
      <aside className="notice" role="alert">
        {error} 브라우저의 사이트 데이터 저장 허용 여부를 확인해 주세요.
        <button onClick={() => store.retry()}>다시 시도</button>
      </aside>
    )
  return (
    <div className="shell" onClickCapture={releasePointerFocus}>
      <TopBar nav={nav} open={open} />
      {error && (
        <aside className="notice" role="alert">
          {error}
          <button onClick={() => store.retry(conflict)}>
            {conflict ? '내 변경으로 덮어쓰기' : '다시 시도'}
          </button>
          {conflict && <button onClick={store.discardPending}>내 변경 버리기</button>}
          <button onClick={copyText}>이날의 기록 복사</button>
          {copyMessage}
        </aside>
      )}
      <main className={'cover view-' + view}>
        <div className="sheets">
          <div className="spine" aria-hidden="true" />
          <Suspense fallback={fallback}>
            {view === 'day' ? (
              <DayView
                key={date + ':' + revision}
                panelOpen={!!panel}
                historyButtons={historyButtons}
                {...props}
                draft={store.drafts[date] ?? ''}
                setDraft={store.setDraft}
                saving={saving}
              />
            ) : view === 'years' ? (
              <YearsView {...props} />
            ) : view === 'future' ? (
              <FutureLog {...props} close={() => navigate(date, 'month')} />
            ) : view === 'month' ? (
              <MonthView {...props} />
            ) : (
              <WeekView {...props} />
            )}
          </Suspense>
        </div>
      </main>
      {updateReady && !saving && !error && (
        <aside className="notice">
          새 버전이 준비됐어요.<button onClick={() => updateServiceWorker(true)}>업데이트</button>
        </aside>
      )}
      {(sync.conflict || sync.reconnect) && panel !== 'settings' && (
        <aside className="notice">
          {sync.reconnect ? '동기화를 계속하려면 다시 연결해 주세요.' : '동기화할 기록을 선택해 주세요.'}
          <button onClick={() => open('settings')}>설정 열기</button>
        </aside>
      )}
      {panel && (
        <Dialog
          title={
            panel === 'settings'
              ? '설정'
              : panel === 'index'
                ? '기록 색인'
                : Number(panel.slice(5)) + '월의 목표'
          }
          close={close}
        >
          <Suspense fallback={fallback}>
            {panel === 'index' ? (
              <JournalIndex
                today={today}
                data={data}
                openMonth={(month) => {
                  close()
                  navigate(month + '-01', 'month')
                }}
                jump={(day, id, keyboard) => {
                  close()
                  navigate(day, 'day')
                  jump({ day, id, keyboard })
                }}
              />
            ) : panel === 'settings' ? (
              <Settings
                data={data}
                update={update}
                sync={sync}
                restore={async (data, expected) => {
                  await store.restore(data, expected)
                  resetEditor((n) => n + 1)
                }}
                clear={async () => {
                  sync.stopForLocalClear()
                  await store.clear()
                  resetEditor((n) => n + 1)
                }}
                close={close}
              />
            ) : (
              <GoalEditor month={panel} data={data} update={update} close={close} />
            )}
          </Suspense>
        </Dialog>
      )}
    </div>
  )
}
