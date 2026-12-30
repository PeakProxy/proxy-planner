import catalog from './catalog.json' with { type: 'json' }
import { bandwidth, compare, findPlans } from './planner.mjs'

const help = `PeakProxy Planner | offline USD estimates | catalog ${catalog.version}

  node cli.mjs find [network or task words]
  node cli.mjs bandwidth <requests/day> <KB/request> [days=30]
  node cli.mjs compare <plan-id> <GB/month> <other USD/GB> [unused-percent]

Examples
  node cli.mjs find residential city
  node cli.mjs bandwidth 1000 500 30
  node cli.mjs compare residential 100 1.25 20

Include unused-percent for a subscription, omit for pay as you go.
Add --json to any command for machine-readable output.
Current rates and payment terms: https://peakproxy.io/pricing`

const money = (cents) => '$' + BigInt(cents) / 100n + '.' + String(cents % 100).padStart(2, '0')
function priceLine(price) {
  const name = price.name.padEnd(22)
  if (price.totalCents === null)
    return `${name}  Outside single-order range (${price.minGB} to ${price.maxGB} GB)`
  const cap = price.capped ? ' (capped)' : ''
  const extra = price.samePriceGB ? `  ${price.samePriceGB} GB costs the same` : ''
  return `${name}  ${money(price.unitCents)}/GB  ${money(price.totalCents).padStart(10)}${cap}${extra}`
}

function whole(value) {
  if (!/^\d+$/.test(value))
    throw new RangeError('Use whole numbers for traffic, days and unused percent.')
  return Number(value)
}

function run(argv) {
  const json = argv.includes('--json')
  const [command, ...args] = argv.filter((arg) => arg !== '--json')
  if (!command || command === '--help' || command === '-h' || command === 'help')
    return console.log(help)
  const result = { command, catalogVersion: catalog.version, currency: catalog.currency }
  const lines = []
  if (command === 'find') {
    result.plans = findPlans(catalog.plans, args.join(' '))
    if (!result.plans.length)
      throw new RangeError('No matching plans. Run "find" to list every plan.')
    for (const p of result.plans) {
      lines.push(
        `${p.name}  [${p.id}]`,
        `  ${p.task}`,
        `  ${p.description}`,
        `  ${p.category} | ${p.coverage} | ${p.billing} | ${p.entryRate}`,
        `  https://peakproxy.io/products/${p.id}`,
        '',
      )
    }
  } else if (command === 'bandwidth' && (args.length === 2 || args.length === 3)) {
    const data = bandwidth(catalog.plans, ...args.map(whole))
    Object.assign(result, data)
    lines.push(
      `${data.requests} requests over ${data.days} days | ${data.transferKB} KB | ${data.gb} GB package`,
      '',
      'Plan                    Tier rate       Total',
      ...data.prices.map(priceLine),
    )
  } else if (command === 'compare' && (args.length === 3 || args.length === 4)) {
    const [id, gb, rate, unused] = args
    const plan = catalog.plans.find((p) => p.id === id)
    const data = compare(plan, whole(gb), rate, unused === undefined ? null : whole(unused))
    Object.assign(result, data)
    const { peak, other, monthlyDifferenceCents: diff } = data
    lines.push(
      `Monthly comparison for ${peak.gb} GB purchased`,
      priceLine(peak),
      `${other.model.padEnd(22)}  ${money(other.unitCents)}/GB  ${money(other.totalCents).padStart(10)}`,
      `Other plan: ${other.unusedPercent}% unused, ${money(other.effectiveCents)} per GB used.`,
      diff === 0
        ? 'Monthly totals are equal.'
        : `${diff > 0 ? 'PeakProxy' : 'The other plan'} costs ${money(Math.abs(diff))} less per month (${money(Math.abs(data.annualDifferenceCents))} over 12 months).`,
    )
  } else {
    throw new RangeError('Unknown command or incorrect number of arguments.')
  }
  if (json) return console.log(JSON.stringify(result, null, 2))
  if (lines.at(-1)) lines.push('')
  lines.push(`USD estimates | catalog ${catalog.version} | confirm at https://peakproxy.io/pricing`)
  console.log(lines.join('\n'))
}

try {
  run(process.argv.slice(2))
} catch (error) {
  console.error(`${error.message} See node cli.mjs --help`)
  process.exitCode = 1
}
