export function RecordLines({ lines }: { lines: string[] }) {
  return (
    <span className="cal-records">
      {lines.map((line, index) => (
        <span key={index}>{line}</span>
      ))}
    </span>
  )
}
