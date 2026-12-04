import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hint } from './audit.mjs'

const report = { tokens: [2, 4, 8, 12, 16, 24, 32].map((n) => ({ name: `--pz-space-${n}`, value: `${n}px` })) }

test('a negative spacing keeps its sign', () => {
  assert.equal(hint(report, 'spacing', '-8px'), 'use calc(-1 * var(--pz-space-8))')
  assert.equal(hint(report, 'spacing', '-6px'), '-8px, calc(-1 * var(--pz-space-8))')
  assert.equal(hint(report, 'spacing', '-2px'), 'use calc(-1 * var(--pz-space-2))')
})

test('a positive spacing takes the closest step', () => {
  assert.equal(hint(report, 'spacing', '8px'), 'use var(--pz-space-8)')
  assert.equal(hint(report, 'spacing', '10px'), '12px, var(--pz-space-12)')
})
