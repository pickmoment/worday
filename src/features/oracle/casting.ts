// King Wen numbers indexed by six bits. The bottom line is the least significant bit.
const sequence = [
  2, 24, 7, 19, 15, 36, 46, 11, 16, 51, 40, 54, 62, 55, 32, 34, 8, 3, 29, 60, 39, 63, 48, 5, 45, 17, 47, 58,
  31, 49, 28, 43, 23, 27, 4, 41, 52, 22, 18, 26, 35, 21, 64, 38, 56, 30, 50, 14, 20, 42, 59, 61, 53, 37, 57,
  9, 12, 25, 6, 10, 33, 13, 44, 1,
]

export const changing = (line: number) => line === 6 || line === 9

export function toss() {
  return Array.from(crypto.getRandomValues(new Uint8Array(3)), (byte) => 2 + (byte & 1))
}

export function sum(coins: number[]) {
  return coins.reduce((a, b) => a + b, 0)
}

export function readCast(lines: number[]) {
  if (lines.length !== 6 || !lines.every((n) => [6, 7, 8, 9].includes(n)))
    throw new Error('여섯 효가 필요합니다.')
  const number = (values: number[]) => sequence[values.reduce((bits, line, i) => bits | ((line % 2) << i), 0)]
  const after = lines.map((n) => (changing(n) ? 15 - n : n))
  const primary = number(lines)
  const related = number(after)
  const moving = lines.flatMap((n, i) => (changing(n) ? [i] : []))
  const stable = lines.flatMap((n, i) => (changing(n) ? [] : [i]))
  // 주희의 변점법을 따른다. 두 효를 읽을 때 중심이 되는 효를 먼저 둔다.
  const count = moving.length
  const useRelated = count >= 4
  const focus = count <= 2 ? moving.slice().reverse() : useRelated ? stable : []
  const special = count === 6 && primary <= 2
  const rule = [
    '변효가 없어 본괘의 괘사를 읽습니다.',
    '본괘에서 변하는 한 효를 읽습니다.',
    '본괘에서 변하는 두 효 중 위쪽 효를 중심으로 읽습니다.',
    '본괘와 지괘의 괘사를 함께 읽습니다.',
    '지괘에서 변하지 않은 두 자리 중 아래쪽 효를 중심으로 읽습니다.',
    '지괘에서 변하지 않은 한 자리를 읽습니다.',
    special
      ? '여섯 효가 모두 변해 ' + (primary === 1 ? '건의 용구' : '곤의 용육') + '를 읽습니다.'
      : '여섯 효가 모두 변해 지괘의 괘사를 읽습니다.',
  ][count]
  return { primary, related, after, moving, focus, special, rule, useRelated }
}
