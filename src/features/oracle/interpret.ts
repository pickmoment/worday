import { readCast } from './casting'
import book from './book.json'

export function interpret(lines: number[]) {
  const cast = readCast(lines)
  const { primary, related, moving, focus, useRelated, special } = cast
  const first = book[primary - 1]
  const second = book[related - 1]
  const main = useRelated && !special ? second : first
  // 용구와 용육은 각각 건과 곤의 여섯 줄이 모두 바뀔 때 읽는 별도 문장이다.
  const selected = special ? [6] : focus
  const tips = selected.map((i) => main.lines[i].tip)
  if (moving.length === 3) tips.push(first.advice[0], second.advice[0])
  if (moving.length === 6 && !special) tips.push(second.advice[0])
  return { ...cast, first, second, main, selected, tips }
}
