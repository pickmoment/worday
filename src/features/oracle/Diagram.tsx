import { changing } from './casting'
export function Diagram({
  lines,
  mark = true,
  animate = false,
}: {
  lines: number[]
  mark?: boolean
  animate?: boolean
}) {
  return (
    <div
      className="gua"
      role="img"
      aria-label={
        '아래부터 ' +
        lines.map((n) => (n % 2 ? '양' : '음') + (mark && changing(n) ? ' 변효' : '')).join(', ')
      }
    >
      {Array.from({ length: 6 }, (_, i) => {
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
