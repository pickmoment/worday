import { useState, type ReactNode } from 'react'

// Keep the native keyboard and toggle behavior. Build large lists only while visible.
export function DeferredDetails({
  summary,
  className,
  children,
}: {
  summary: ReactNode
  className?: string
  children: () => ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  return (
    <details className={className} onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>{summary}</summary>
      {expanded && children()}
    </details>
  )
}
