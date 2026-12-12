interface Props {
  /** 0–5 */
  score: number
  color: string
}

/** Ten dots, one per half point; lit dots take the carrier color. */
export function DotMeter({ score, color }: Props) {
  const lit = Math.round(score * 2)
  return (
    <span className="dotmeter" role="img" aria-label={`${score.toFixed(1)} of 5`}>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={i < lit ? { background: color } : undefined} />
      ))}
    </span>
  )
}
