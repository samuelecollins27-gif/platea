/**
 * Cloud sync (Supabase). Both values are public by design: the key only allows what the
 * database's row-level security rules allow (each person reads and writes their own diary).
 * Leave empty to run without sync.
 */
export const SUPABASE_URL = 'https://mddkaydccniybnuebmhm.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_DifSHmw4MO0tBOd-heix1A_fUHyd4-b'

/**
 * TMDb (themoviedb.org) for the film search in «Registra». Paste either the API key (v3) or the
 * read access token (v4) from themoviedb.org → Settings → API. Empty = plain text field.
 */
export const TMDB_KEY = '60e5b803d1c5c1151acddd6ef7915cc1'
