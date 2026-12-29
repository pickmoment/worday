import { PriorityMark } from '../../ui/PriorityMark'
import type { Word } from '../../domain/types'

export function LineMarks({ word, toggle }: { word: Word; toggle?: () => void }) {
  return (
    <>
      <PriorityMark label={word.text} marked={word.important} toggle={toggle} />
      {word.inspired && word.bullet !== 'idea' && (
        <i className="inspired" aria-label="영감">
          !
        </i>
      )}
      {(word.moves ?? 0) > 1 && (
        <small className="move-count" aria-label={word.moves + '회 이월'}>
          {word.moves}
        </small>
      )}
    </>
  )
}

export function ScheduledDate({ word }: { word: Word }) {
  const to = word.scheduledFor
  if (!to) return null
  return (
    <time dateTime={to} className="scheduled-date">
      {to.slice(2).replaceAll('-', '.')}
      {to.length === 7 ? '월' : ''}
    </time>
  )
}
