import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import catalog from '../catalog.json' with { type: 'json' }
import { bandwidth, compare, findPlans, quote } from '../planner.mjs'

const { plans } = catalog
const standard = plans.find((p) => p.id === 'residential')

test('network and task search include rentals, speed tiers and metered products', () => {
  assert.equal(findPlans(plans, '').length, 11)
  assert.equal(findPlans(plans, 'Gb').length, 6)
  assert.deepEqual(
    findPlans(plans, 'residential ASN').map((p) => p.id),
    ['premium-residential'],
  )
  assert.equal(findPlans(plans, 'isp monthly speed')[0].id, 'isp-unlimited')
  assert.equal(findPlans(plans, 'mobile carrier')[0].id, 'mobile-ip')
  assert.deepEqual(findPlans(plans, 'no-such-product'), [])
})

test('decimal KB round up once, after multiplying the entire workload', () => {
  assert.equal(bandwidth(plans, 1, 1, 1).gb, 1)
  assert.equal(bandwidth(plans, 1000, 1000, 1).gb, 1)
  assert.equal(bandwidth(plans, 1, 1000001, 1).gb, 2)
  const example = bandwidth(plans, 1000, 500)
  assert.equal(example.gb, 15)
  assert.equal(example.requests, '30000')
  assert.equal(example.transferKB, '15000000')
  assert.equal(example.prices.length, 6)
  assert.equal(example.prices.find((p) => p.id === 'residential').totalCents, 1500)
})

test('volume caps expose same-price packages and never reverse at a tier', () => {
  assert.equal(quote(standard, 23).samePriceGB, 25)
  assert.equal(quote(standard, 24).capped, true)
  assert.equal(quote(standard, 24).totalCents, 2300)
  assert.equal(quote(standard, 25).unitCents, 92)
  for (const plan of plans.filter((p) => p.tiers)) {
    let previous = 0
    for (let gb = plan.minGB; gb <= plan.maxGB; gb++) {
      const { totalCents, samePriceGB } = quote(plan, gb)
      assert.ok(Number.isSafeInteger(totalCents) && totalCents >= previous)
      if (samePriceGB) assert.equal(totalCents, quote(plan, samePriceGB).totalCents)
      previous = totalCents
    }
  }
})

test('outside the single-order range there is no invented partial estimate', () => {
  assert.ok(bandwidth(plans, 10001, 1000000, 1).prices.every((p) => p.totalCents === null))
  assert.throws(() => quote(standard, 10001), /per order/)
  assert.throws(
    () =>
      quote(
        plans.find((p) => p.id === 'mobile-ip'),
        10,
      ),
    /metered/,
  )
})

test('unused allowance changes effective subscription rate, keeping purchased totals equal', () => {
  const a = compare(standard, 100, '1.25', 20)
  assert.equal(a.other.totalCents, 12500)
  assert.equal(a.other.effectiveCents, 156)
  assert.equal(a.monthlyDifferenceCents, 4000)
  assert.equal(a.annualDifferenceCents, 48000)
  const b = compare(standard, 100, '1.25')
  assert.equal(b.other.effectiveCents, 125)
  assert.equal(b.other.totalCents, a.other.totalCents)
  assert.equal(compare(standard, 100, '0.85').monthlyDifferenceCents, 0)
  assert.equal(compare(standard, 100, '0.75').monthlyDifferenceCents, -1000)
})

test('invalid or unsafe quantities and comparisons fail explicitly', () => {
  for (const n of [0, -1, 2.5, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => bandwidth(plans, n, 10), RangeError)
  for (const rate of ['0', '1e3', '-1', '1.0001', '1.2x', '9999999999999999'])
    assert.throws(() => compare(standard, 1, rate), RangeError)
  for (const waste of [-1, 96, 100, 1.5])
    assert.throws(() => compare(standard, 1, '1.00', waste), RangeError)
})

test('CLI provides parseable JSON and returns errors on stderr', () => {
  const execute = (...args) =>
    spawnSync(process.execPath, [fileURLToPath(new URL('../cli.mjs', import.meta.url)), ...args], {
      encoding: 'utf8',
    })
  const ok = execute('compare', 'residential', '100', '1.25', '20', '--json')
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal(JSON.parse(ok.stdout).peak.totalCents, 8500)
  const bad = execute('bandwidth', '1e2', '200')
  assert.equal(bad.status, 1)
  assert.equal(bad.stdout, '')
  assert.match(bad.stderr, /whole numbers/)
})
