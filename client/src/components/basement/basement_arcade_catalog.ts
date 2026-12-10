export type ArcadeEntry = {
  title: string
  description: string
  cover?: string
  url?: string
  source?: string
}

// Soyverse content only. Add a URL, source and cover to enable a slot.
export const ARCADE_EXPERIMENTS: readonly ArcadeEntry[] = Array.from({ length: 12 }, (_, index) => ({
  title: 'SLOT ' + String(index + 1).padStart(2, '0'),
  description: 'RESERVED FOR SOYVERSE EXPERIMENTS'
}))
export const ARCADE_FEATURED: readonly ArcadeEntry[] = Array.from({ length: 3 }, (_, index) => ({
  title: 'FEATURED ' + String(index + 1).padStart(2, '0'),
  description: 'RESERVED FOR SOYVERSE PROJECTS'
}))

export type ArcadeInput = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'back' | 'next' | 'previous'
export type ArcadeSelection = { row: number; source: boolean }
export const FEATURE_START = ARCADE_EXPERIMENTS.length + 1
const LAST_ROW = FEATURE_START + ARCADE_FEATURED.length - 1
export const ACCOUNT_ROW = LAST_ROW + 1
export const TERMINAL_ROW = ACCOUNT_ROW + 1
export const ARCADE_CODE: readonly ArcadeInput[] = ['up','up','down','down','left','right','left','right','b','a']

export function moveArcadeSelection(selection: ArcadeSelection, key: ArcadeInput): ArcadeSelection {
  const { row, source } = selection
  const experiment = row > 0 && row < FEATURE_START
  const featured = row >= FEATURE_START && row <= LAST_ROW
  const select = (next: number, nextSource = false) => ({ row: Math.max(0, Math.min(TERMINAL_ROW, next)), source: nextSource })
  switch (key) {
    case 'next': return experiment && !source ? select(row, true) : select(row + 1)
    case 'previous': return source ? select(row) : select(row - 1, row > 1 && row <= FEATURE_START)
    case 'down': return featured ? select(ACCOUNT_ROW) : row === TERMINAL_ROW ? select(1) : select(row + 1)
    case 'up': return row === 1 ? select(TERMINAL_ROW) : row === TERMINAL_ROW ? select(ACCOUNT_ROW) : row === ACCOUNT_ROW ? select(LAST_ROW) : featured ? select(FEATURE_START - 1) : select(row - 1)
    case 'right': return row === 0 ? select(TERMINAL_ROW) : experiment ? select(row, true) : row === ACCOUNT_ROW ? select(TERMINAL_ROW) : featured && row < LAST_ROW ? select(row + 1) : row === LAST_ROW ? select(ACCOUNT_ROW) : selection
    case 'left': return row === TERMINAL_ROW ? select(0) : row === ACCOUNT_ROW ? select(LAST_ROW) : source ? select(row) : featured && row > FEATURE_START ? select(row - 1) : selection
    case 'b': return source ? select(row) : select(0)
    default: return selection
  }
}
