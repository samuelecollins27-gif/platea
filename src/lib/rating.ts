/** Tapping star `n`: sets it; the same star again takes off half; a third time clears the rating (0). */
export const nextRating = (now: number, n: number): number => (now === n ? n - 0.5 : now === n - 0.5 ? 0 : n)
