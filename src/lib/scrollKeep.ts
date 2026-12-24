const KEY = 'platea:scroll'

/** Remembers how far down the page was as it unloads: by then browsers no longer save changes to the history entry. */
export function keepScroll(y: number) {
  try { sessionStorage.setItem(KEY, String(y)) } catch { /* private mode */ }
}

/** After a reload, puts that position back in the history entry, where App looks for it. */
export function takeScroll() {
  try {
    const y = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    if (y !== null && history.state?.v) history.replaceState({ ...history.state, y: Number(y) || 0 }, '')
  } catch { /* private mode */ }
}
