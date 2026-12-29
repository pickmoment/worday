import './priority.css'

export function InkStar() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
    >
      <path d="M11.6 1.8Q10 9.3 8.6 18.1 M2.1 10.9Q10 9.5 17.7 9 M5 4.9Q10.1 9.5 15.6 15.3 M3.7 16Q9.9 10.2 16.5 4" />
    </svg>
  )
}

type Props = { marked?: boolean; label: string; toggle?: () => void }

export function PriorityMark({ marked, label, toggle }: Props) {
  if (!toggle)
    return marked ? (
      <span className="priority-mark important" aria-hidden>
        <InkStar />
      </span>
    ) : null
  return (
    <button
      type="button"
      className={'priority-mark' + (marked ? ' important' : '')}
      aria-label={label + ' 중요 표시'}
      aria-pressed={!!marked}
      onClick={toggle}
    >
      <InkStar />
    </button>
  )
}
