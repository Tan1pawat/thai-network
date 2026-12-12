/** Theme.glide as a MapLibre easing function: ease-out-quart, no overshoot. */
export const glide = (t: number) => 1 - (1 - t) ** 4
