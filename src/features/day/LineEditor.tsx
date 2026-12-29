import { useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { editWord, normalizeWord } from '../../domain/diary'
import { adjacentItem, type EditPoint } from './caret'
import { TEXT_LIMIT } from '../../domain/limits'
import type { Entry, Word, ViewProps } from '../../domain/types'

export function LineEditor({
  entry,
  word,
  close,
  edge,
  move,
  erase,
  update,
}: {
  entry: Entry
  word: Word
  close: () => void
  edge: EditPoint['edge']
  move: (direction: -1 | 1) => void
  erase: (keepWriting: boolean) => void
  update: ViewProps['update']
}) {
  const [text, setText] = useState(word.text)
  const field = useRef<HTMLTextAreaElement>(null)
  const value = normalizeWord(text)
  const leaving = useRef(false)
  const problem = entry.words.some((w) => w.id !== word.id && w.text === value)
    ? '이미 같은 기록이 있어요.'
    : ''
  function remove() {
    leaving.current = true
    erase(true)
  }
  function save(direction?: -1 | 1) {
    if (leaving.current) return
    if (problem) {
      field.current?.focus()
      return
    }
    leaving.current = true
    if (!value) {
      erase(direction !== undefined)
      return
    }
    if (word.text !== value) update((d) => editWord(d, entry.date, word.id, value))
    if (direction) move(direction)
    else close()
  }
  return (
    <form
      className="line-editor"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget) && !problem) save()
      }}
    >
      <textarea
        rows={1}
        ref={field}
        autoFocus
        aria-label="기록 고치기"
        maxLength={TEXT_LIMIT}
        onFocus={(e) => {
          const at = edge === 'end' ? text.length : 0
          e.target.setSelectionRange(at, at)
        }}
        data-unchanged={text === word.text}
        value={text}
        onChange={(e) => {
          const input = e.nativeEvent as InputEvent
          if (!input.isComposing && !e.target.value.trim() && input.inputType?.endsWith('Backward')) {
            remove()
            return
          }
          setText(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key === 'Backspace' && !value) {
            e.preventDefault()
            remove()
            return
          }
          const direction = adjacentItem(e)
          if (direction && (direction === 1 || entry.words[0].id !== word.id)) {
            e.preventDefault()
            save(direction)
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            save(1)
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
        }}
      />
      <button type="submit" aria-label="저장" disabled={!!problem} onPointerDown={(e) => e.preventDefault()}>
        <Check size={17} />
      </button>
      <button type="button" aria-label="수정 취소" onPointerDown={(e) => e.preventDefault()} onClick={close}>
        <X size={17} />
      </button>
      {problem && <span role="alert">{problem}</span>}
    </form>
  )
}
