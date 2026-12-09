/** Words the sidebar spells in capitals. */
const ACRONYMS: Record<string, string> = {
  json: 'JSON',
}

/** Names with a spelling of their own. */
const NAMES: Record<string, string> = {
  'why-not': 'Why Not?',
}

/**
 * A page or section's name in the sidebar, in title case: `rule-priorities` → "Rule Priorities",
 * `json-spec` → "JSON Spec". A section's `index` page is its "Overview".
 */
export function title(name: string): string {
  const bare = name.replace(/\.(g[jt]s\.)?md$/, '')
  if (bare === 'index') return 'Overview'
  if (NAMES[bare]) return NAMES[bare]
  return bare
    .split('-')
    .filter(Boolean)
    .map(word => ACRONYMS[word] ?? word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}
