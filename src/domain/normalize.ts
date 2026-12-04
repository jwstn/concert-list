const CREDIT_TAIL = /\b(feat|ft|featuring|with|vs)\b.*$/i
const TRIBUTE = /\b(tribute|cover band|karaoke|experience)\b/i

export const normalizeName = (input: string): string => {
  const folded = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()

  const withoutCredit = folded.replace(CREDIT_TAIL, "").trim()
  return withoutCredit.replace(/^the\s+/, "").trim()
}

export const nameVariants = (input: string): ReadonlyArray<string> => {
  const base = normalizeName(input)
  const variants = new Set<string>([base])

  const withoutParens = normalizeName(input.replace(/\([^)]*\)/g, " "))
  if (withoutParens !== "") variants.add(withoutParens)

  const compact = base.replace(/[.-]/g, " ").replace(/\s+/g, " ").trim()
  if (compact !== "") variants.add(compact)

  return [...variants].filter((variant) => variant.length > 0)
}

export const isTributeName = (name: string): boolean => TRIBUTE.test(name)

const tokenSet = (value: string): ReadonlySet<string> =>
  new Set(value.split(/\s+/).filter((token) => token.length > 0))

const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  if (a.size === 0 || b.size === 0) return 0
  let intersection = 0
  for (const token of a) if (b.has(token)) intersection += 1
  return intersection / (a.size + b.size - intersection)
}

/**
 * 1.0 for an exact normalized match, 0.85 for containment, 0.5–1.0 for a
 * strong token overlap, 0 below that.
 */
export const similarityScore = (left: string, right: string): number => {
  const a = normalizeName(left)
  const b = normalizeName(right)
  if (a === "" || b === "") return 0
  if (a === b) return 1
  if (a.includes(b) || b.includes(a)) return 0.85
  const similarity = jaccard(tokenSet(a), tokenSet(b))
  return similarity >= 0.6 ? 0.5 + 0.5 * similarity : 0
}
