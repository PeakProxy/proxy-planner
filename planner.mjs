function positive(value, label) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new RangeError(`${label} must be a positive whole number.`)
}

function safeNumber(value) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError('Value too large for an exact estimate. Reduce the workload or rate.')
  return Number(value)
}

export function findPlans(plans, query) {
  const words = query.trim().toLowerCase().split(/\s+/)
  const primary = []
  const related = []
  const matches = (text) => words.every((word) => text.includes(word))
  for (const plan of plans) {
    const { id, name, category, task, billing, description } = plan
    const text = [id, name, category, task, billing].join(' ').toLowerCase()
    if (matches(text)) primary.push(plan)
    else if (matches(text + ' ' + description.toLowerCase())) related.push(plan)
  }
  return primary.concat(related)
}

export function quote(plan, gb) {
  positive(gb, 'GB')
  if (!plan?.tiers) throw new RangeError('Choose a metered plan ID. Run "find GB" for options.')
  if (gb < plan.minGB || gb > plan.maxGB)
    throw new RangeError(`${plan.name} accepts ${plan.minGB} to ${plan.maxGB} GB per order.`)
  const tier = plan.tiers.findLast((t) => t.minGB <= gb)
  const next = plan.tiers.find((t) => t.minGB > gb)
  const raw = tier.unitCents * gb
  // Just below a volume break, the next tier's entry total can be lower.
  const totalCents = next ? Math.min(raw, next.minGB * next.unitCents) : raw
  return {
    id: plan.id,
    name: plan.name,
    gb,
    unitCents: tier.unitCents,
    totalCents,
    capped: totalCents < raw,
    samePriceGB: next && totalCents === next.minGB * next.unitCents ? next.minGB : null,
  }
}

export function bandwidth(plans, daily, kb, days = 30) {
  positive(daily, 'Requests per day')
  positive(kb, 'KB per request')
  positive(days, 'Days')
  const requests = BigInt(daily) * BigInt(days)
  const transferKB = requests * BigInt(kb)
  const gb = safeNumber((transferKB + 999999n) / 1000000n)
  const prices = plans
    .filter((p) => p.tiers)
    .map((p) =>
      gb >= p.minGB && gb <= p.maxGB
        ? quote(p, gb)
        : { id: p.id, name: p.name, totalCents: null, minGB: p.minGB, maxGB: p.maxGB },
    )
  return { days, requests: String(requests), transferKB: String(transferKB), gb, prices }
}

export function compare(plan, gb, rate, unusedPercent = null) {
  const peak = quote(plan, gb)
  if (typeof rate !== 'string' || rate.length > 20 || !/^\d+(?:\.\d{1,2})?$/.test(rate))
    throw new RangeError('Use a positive USD rate with at most two decimal places, e.g. 1.25.')
  const [whole, fraction = ''] = rate.split('.')
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  if (cents === 0n) throw new RangeError('The comparison rate must be at least $0.01.')
  const unused = unusedPercent ?? 0
  if (!Number.isInteger(unused) || unused < 0 || unused > 95)
    throw new RangeError('Unused percent must be a whole number from 0 to 95.')
  // Both monthly totals buy the same GB. Expiry affects only cost per GB used.
  const used = BigInt(100 - unused)
  const otherTotalCents = safeNumber(cents * BigInt(gb))
  const monthlyDifferenceCents = otherTotalCents - peak.totalCents
  return {
    peak,
    other: {
      model: unusedPercent === null ? 'Pay as you go' : 'Subscription',
      unitCents: Number(cents),
      unusedPercent: unused,
      effectiveCents: safeNumber((cents * 100n + used / 2n) / used),
      totalCents: otherTotalCents,
    },
    monthlyDifferenceCents,
    annualDifferenceCents: safeNumber(BigInt(monthlyDifferenceCents) * 12n),
  }
}
