import { useEffect, useRef, useState } from 'react'

/** Theme.glide as a MapLibre easing function: ease-out-quart, no overshoot. */
export const glide = (t: number) => 1 - (1 - t) ** 4

/** True when the user asked the OS for less motion. Check at the moment you animate (it can change). */
export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Count a number up (or down) to `target` with the glide curve, e.g. scores and prices on the Doto font.
 * Starts from the previous value when the target changes. Reduced motion or `ms <= 0`: jumps straight to target.
 */
export function useCountUp(target: number, ms = 600): number {
  const instant = ms <= 0 || prefersReducedMotion()
  const [value, setValue] = useState(instant ? target : 0)
  const from = useRef(value)
  useEffect(() => {
    if (instant) {
      from.current = target
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const v = a + (target - a) * glide(t)
      from.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms, instant])
  return instant ? target : value
}

/** Re-trigger a one-shot CSS animation class (e.g. m-shake, m-pop) on an element. */
export function replay(el: Element | null, cls: string) {
  if (!el || prefersReducedMotion()) return
  el.classList.remove(cls)
  void (el as HTMLElement).offsetWidth // restart the animation
  el.classList.add(cls)
}
