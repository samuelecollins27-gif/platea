const KEY = 'platea:draft'

/**
 * The film being logged, kept while the app is open so that changing tab doesn't lose it.
 * `from` names the film in cinemas now the form was opened with, '' when opened empty.
 */
export function saveDraft(from: string, form: object) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ from, form })) } catch { /* full or private mode */ }
}

export function readDraft<T extends object>(from: string): T | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { from: string; form: T } | null
    return d && (from === '' || d.from === from) ? d.form : null
  } catch {
    return null
  }
}

export function clearDraft() {
  try { sessionStorage.removeItem(KEY) } catch { /* private mode */ }
}
