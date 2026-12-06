export interface SupermarketLookup {
  id: string
  name: string
  branch?: string | null
  store_code?: string | null
}

function normaliseToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Match spreadsheet BRANCH / store columns to a supermarket outlet record. */
export function matchSupermarketByBranch(
  branch: string,
  storeCode: string,
  supermarkets: SupermarketLookup[]
): SupermarketLookup | null {
  const normBranch = normaliseToken(branch)
  const normStore = normaliseToken(storeCode)

  if (normStore) {
    const byStore = supermarkets.filter((s) => normaliseToken(s.store_code ?? '') === normStore)
    if (byStore.length === 1) return byStore[0]
    if (byStore.length > 1 && normBranch) {
      const withBranch = byStore.find((s) => normaliseToken(s.branch ?? '') === normBranch)
      if (withBranch) return withBranch
    }
  }

  if (normBranch) {
    const byBranch = supermarkets.filter((s) => normaliseToken(s.branch ?? '') === normBranch)
    if (byBranch.length === 1) return byBranch[0]
  }

  return null
}

/**
 * Chains whose stock and settlement run through one central outlet. Palace's Spintex branch is the
 * warehouse that distributes to every other Palace branch, so a record that names only "Palace"
 * belongs there (the stock-chain checks in lib/migration/stock-chain-data.ts use the same outlet).
 */
const CENTRAL_BRANCH_BY_CHAIN: Record<string, string> = {
  palace: 'spintex',
}

export type SupermarketReferenceResult =
  | { supermarket: SupermarketLookup; how: 'exact' | 'single_outlet' | 'central_default' }
  | { supermarket: null; reason: 'chain_not_found' | 'branch_not_found' | 'branch_required'; candidates: string[] }

/**
 * Resolve a (chain name, branch) pair from a spreadsheet to one supermarket outlet.
 * Case, spacing and punctuation are ignored ("palace" = "PALACE", "Spin-tex" = "SPINTEX").
 * A blank branch resolves to the chain's only outlet, or to its central warehouse outlet; any other
 * multi-branch chain with a blank branch is ambiguous and reported with its branch names.
 */
export function resolveSupermarketReference(
  name: string,
  branch: string,
  supermarkets: SupermarketLookup[]
): SupermarketReferenceResult {
  const normName = normaliseToken(name)
  const normBranch = normaliseToken(branch)
  const outlets = supermarkets.filter((s) => normaliseToken(s.name) === normName)
  const labels = outlets.map((o) => o.branch || o.name)

  if (!outlets.length) return { supermarket: null, reason: 'chain_not_found', candidates: [] }

  if (normBranch) {
    const hit = outlets.find((o) => normaliseToken(o.branch ?? '') === normBranch)
    if (hit) return { supermarket: hit, how: 'exact' }
    return { supermarket: null, reason: 'branch_not_found', candidates: labels }
  }

  if (outlets.length === 1) return { supermarket: outlets[0], how: 'single_outlet' }

  const central = CENTRAL_BRANCH_BY_CHAIN[normName]
  const centralOutlet = central ? outlets.find((o) => normaliseToken(o.branch ?? '') === central) : undefined
  if (centralOutlet) return { supermarket: centralOutlet, how: 'central_default' }

  return { supermarket: null, reason: 'branch_required', candidates: labels }
}

/** The one chain name in the system, when there is exactly one (so a blank chain is unambiguous). */
export function onlyChainName(supermarkets: SupermarketLookup[]): string | null {
  const names = new Map<string, string>()
  for (const s of supermarkets) names.set(normaliseToken(s.name), s.name)
  return names.size === 1 ? [...names.values()][0] : null
}
