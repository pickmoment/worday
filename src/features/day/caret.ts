import type { KeyboardEvent } from 'react'

export type EditPoint = { id: string; edge: 'start' | 'end' }

// Measure wrapped rows with the same font and available width as the textarea.
// Leave movement between visual rows to the browser.
function atVerticalEdge(field: HTMLTextAreaElement, up: boolean) {
  const { selectionStart: caret, value } = field
  if (up ? caret === 0 : caret === value.length) return true
  if (up ? value.slice(0, caret).includes('\n') : value.slice(caret).includes('\n')) return false
  const css = getComputedStyle(field)
  const pitch = parseFloat(css.lineHeight)
  if (field.scrollHeight <= pitch + 1) return true

  const mirror = document.createElement('div')
  Object.assign(mirror.style, {
    position: 'fixed',
    visibility: 'hidden',
    top: '0',
    left: '0',
    width: field.clientWidth + 'px',
    font: css.font,
    lineHeight: css.lineHeight,
    letterSpacing: css.letterSpacing,
    whiteSpace: 'pre-wrap',
    overflowWrap: css.overflowWrap,
    wordBreak: css.wordBreak,
    tabSize: css.tabSize,
  })
  const marker = document.createElement('span')
  marker.textContent = value.slice(caret) || '\u200b'
  mirror.append(value.slice(0, caret), marker)
  document.body.append(mirror)
  const y = marker.getClientRects()[0]?.top ?? 0
  const edge = up ? y < pitch : y >= mirror.offsetHeight - pitch
  mirror.remove()
  return edge
}

export function adjacentItem(event: KeyboardEvent<HTMLTextAreaElement>) {
  const field = event.currentTarget
  if (
    event.nativeEvent.isComposing ||
    event.keyCode === 229 ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    field.selectionStart !== field.selectionEnd
  )
    return 0
  switch (event.key) {
    case 'ArrowLeft':
    case 'Backspace':
      return field.selectionStart === 0 ? -1 : 0
    case 'ArrowRight':
      return field.selectionStart === field.value.length ? 1 : 0
    case 'ArrowUp':
      return atVerticalEdge(field, true) ? -1 : 0
    case 'ArrowDown':
      return atVerticalEdge(field, false) ? 1 : 0
    default:
      return 0
  }
}
