import { Children, type ReactNode } from 'react'

export function RecordLines({ lines }: { lines: ReactNode[] }) {
  return (
    <span className="cal-records">
      {Children.map(lines, (line, index) => (
        <>
          {index > 0 && '\u00a0· '}
          {line}
        </>
      ))}
    </span>
  )
}
