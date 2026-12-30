# PeakProxy Planner

Choose a proxy network, turn request counts into a bandwidth budget and compare two monthly costs. The command line tool works offline with a snapshot of the [PeakProxy public catalog](https://peakproxy.io/pricing). It requires no account, sends no requests and places no orders.

## Try it online

| PeakProxy tool | Local command | What it answers |
| --- | --- | --- |
| [Plan Finder](https://peakproxy.io/plan-finder) | `find` | Which network and billing model fit my task? |
| [Bandwidth Calculator](https://peakproxy.io/bandwidth-calculator) | `bandwidth` | How many whole GB should I plan for? |
| [Proxy Cost Comparator](https://peakproxy.io/tools/proxy-cost-comparator) | `compare` | What would the same monthly package cost elsewhere? |

See [all free tools](https://peakproxy.io/tools) and [PeakProxy guides](https://docs.peakproxy.io/) for connection setup and diagnostics.

## Run locally

Install [Node.js](https://nodejs.org/) 22.16 or newer. Download and unpack this repository, or use Git as shown below. There are no dependencies to install.

### Windows PowerShell

```powershell
git clone https://github.com/PeakProxy/proxy-planner.git
Set-Location proxy-planner
node --version
node cli.mjs --help
```

### Linux and macOS

```sh
git clone https://github.com/PeakProxy/proxy-planner.git
cd proxy-planner
node --version
node cli.mjs --help
```

## Plan a project

**1. Find a network.** Search across network names, tasks and descriptions. Matches in the plan name or task appear first. Run `node cli.mjs find` to see every option.

```sh
node cli.mjs find residential city
node cli.mjs find isp monthly speed
node cli.mjs find GB
```

The first example returns Residential Premium. Use the ID in square brackets for comparisons. Rentals and monthly speed tiers appear in the finder with their entry rates. Bandwidth estimates and cost comparisons cover plans billed per GB.

**2. Estimate traffic.** Supply the daily request count, average KB per request and optionally the number of days. The default is 30 days.

```sh
node cli.mjs bandwidth 1000 500 30
```

That workload is 30,000 requests and 15 GB. Include uploads, downloads and retries in your estimates. One GB is 1,000,000 decimal KB. The tool rounds the whole project's traffic up once, then applies each plan's single-order volume tiers. A capped total means the next tier costs less than multiplying the current tier rate by the requested GB. The output shows when extra GB would cost the same.

**3. Compare monthly costs.** Enter the plan ID, GB purchased each month and the other provider's price in USD per GB. Add the percentage that expires unused for a subscription. Omit it for pay as you go.

```sh
node cli.mjs compare residential 100 1.25 20
node cli.mjs compare residential 100 1.25
```

In the first example, the other provider charges $125 for 100 GB. Using 80 GB makes the effective rate $1.56 per GB used. Both monthly totals use the same purchased volume. The annual difference assumes 12 identical purchases.

## Automation and testing

```sh
node cli.mjs bandwidth 1000 500 30 --json
node cli.mjs compare residential 100 1.25 20 --json
npm start -- find residential city
npm test
```

Add `--json` to any command for structured output. Amounts ending in `Cents` are integer USD cents. A positive `monthlyDifferenceCents` means PeakProxy costs less. Request counts and total KB are decimal strings to preserve large values. A `null` total marks traffic outside the plan's single-order range. Input errors go to standard error and return exit code 1. Run `node --test` directly if npm is unavailable.

## Troubleshooting

- **Unknown plan or no matches**. Run `node cli.mjs find GB` for metered IDs. Try fewer search words.
- **Invalid quantity**. Enter positive whole numbers without grouping separators. Rates accept up to two decimals. Unused traffic accepts whole percentages from 0 to 95 without a percent sign.
- **Price differs from the website**. Check the printed catalog version and download the latest repository snapshot. Public estimates exclude optional upgrades and promo codes. Check [PeakProxy pricing](https://peakproxy.io/pricing) and confirm payment minimums, availability and final totals before ordering.
- **Node cannot load the catalog**. Use Node.js 22.16 or newer and keep `catalog.json`, `planner.mjs` and `cli.mjs` together.

[PeakProxy](https://peakproxy.io/)
