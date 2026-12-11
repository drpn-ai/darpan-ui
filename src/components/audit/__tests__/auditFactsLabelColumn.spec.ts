import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// DRP-245 (Aditi 2026-12-11, Gorjana R9 F-218286): an amount's label as long as R9's "HotWax return total (items,
// promotions, tax, shipping), or what was refunded where Shopify refunded another amount, less any gift-card refund"
// took the whole row under `max-content`, and the value column shrank to 0 px: the amounts were on the page, unseen.
// The label column wraps at a share of the width, so the value always has room.
const files = ['../AuditFindingDetail.vue', '../AuditColumns.vue']

function factsColumns(source: string): string[] {
  return [...source.matchAll(/\.audit-facts\s*\{[^}]*?grid-template-columns:\s*([^;]+);/g)].map((m) => (m[1] ?? "").trim())
}

describe('the amounts list keeps room for the value', () => {
  for (const file of files) {
    it(`${file}: the label column is never sized to the label's full width`, () => {
      const columns = factsColumns(readFileSync(resolve(__dirname, file), 'utf8'))
      expect(columns.length).toBeGreaterThan(0)
      for (const value of columns) {
        expect(value.split(/\s+(?![^(]*\))/)[0]).not.toBe('max-content')
        expect(value).toMatch(/fit-content\(/)
      }
    })
  }
})
