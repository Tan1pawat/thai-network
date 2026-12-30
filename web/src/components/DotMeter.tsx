import type { CSSProperties } from 'react'
import { useT } from '../lib/i18n'

interface Props {
  /** 0–5 */
  score: number
  color: string
}

/** Ten dots, one per half point; lit dots take the carrier color and stagger left→right. */
export function DotMeter({ score, color }: Props) {
  const { t } = useT()
  const lit = Math.round(score * 2)
  return (
    <span className="dotmeter" role="img" aria-label={t('meter.aria', { score: score.toFixed(1) })}>
      {Array.from({ length: 10 }, (_, i) => (
        <i
          key={i}
          className={i < lit ? 'dot-lit' : undefined}
          style={i < lit ? ({ background: color, '--i': Math.min(i, 8) } as CSSProperties) : undefined}
        />
      ))}
    </span>
  )
}
