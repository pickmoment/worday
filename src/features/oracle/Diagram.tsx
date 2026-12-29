import { changing } from './casting'
export function Diagram({
  lines,
  rows = 6,
  mark = true,
  animate = false,
}: {
  lines: number[]
  rows?: 1 | 3 | 6
  mark?: boolean
  animate?: boolean
}) {
  return (
    <div
      className="gua"
      role="img"
      aria-label={
        (rows === 1 ? '' : '아래부터 ') +
        lines.map((n) => (n % 2 ? '양' : '음') + (mark && changing(n) ? ' 변효' : '')).join(', ')
      }
    >
      {Array.from({ length: rows }, (_, i) => {
        const value = lines[i]
        return (
          <span
            key={i}
            className={
              !value ? 'blank' : (value % 2 ? 'yang' : 'yin') + (mark && changing(value) ? ' moving' : '')
            }
            style={{ animationDelay: animate ? i * 110 + 'ms' : '0ms' }}
          />
        )
      })}
    </div>
  )
}
