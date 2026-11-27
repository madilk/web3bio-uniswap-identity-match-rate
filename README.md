# Web3.bio Identity Match Rate: Enrich Uniswap Wallets with ENS, Farcaster and X Handles

> **Full write-up:** [From wallets to people: a hands-on look at the Web3.bio API](https://www.scalolabs.com/blog/web3-analytics/from-wallets-to-people-web3bio-api-web3-identity-graph)

## What this does

Every on-chain team ends up with thousands of wallet addresses and no idea who is behind them. [Web3.bio](https://api.web3.bio/) returns every public profile linked to a wallet, ENS name, Farcaster username or social handle in one consistent JSON format.

This repo contains the two pieces behind the experiment in the post:

1. A **Dune SQL** query that samples 300 Uniswap (Ethereum) wallets from the last 30 days, dropping wallets with more than 100 swaps to filter out bots and MEV searchers. It orders by a hash of the address, so anyone running it gets the same 300 wallets.
2. A **zero-dependency Node.js script** that runs each wallet through `GET https://api.web3.bio/profile/{address}`, counts a wallet as identified only if it has at least one *named* profile (ENS, Farcaster, Lens, Basenames; the bare `ethereum` record is ignored), and reports match rate by platform and by 30-day volume bucket.

## Business use case for marketers

- Turn a list of hex addresses into X and Farcaster accounts you can engage, support or invite into your community.
- Screen airdrop and allowlist wallets: a long-lived ENS name or active Farcaster account is a useful signal next to on-chain sybil checks (not proof on its own).
- Enrich your CRM with names, avatars and social links.

In the post's sample of 300 ordinary Uniswap traders, about one in twelve had a public identity Web3.bio could find and about one in thirty had a linked X handle. Treat links as leads, not proof: most X links are self-reported. See the full write-up for the numbers and tips.

## Setup

Requirements: Node.js 18+ (uses built-in `fetch`; no `npm install`).

```bash
cp .env.example .env        # optional: add WEB3BIO_API_KEY for a higher rate limit
```

1. Run [`dune/uniswap_sample.sql`](dune/uniswap_sample.sql) in Dune and export the result as CSV with columns `wallet,swaps,volume_usd`.
2. Run the script:

```bash
node web3bio_uniswap_match_rate.js uniswap_wallets.csv
node web3bio_uniswap_match_rate.js uniswap_wallets.csv --limit 10   # quick test
# or load the optional key from .env:
node --env-file=.env web3bio_uniswap_match_rate.js uniswap_wallets.csv
```

Output: `<input>_web3bio.csv` (one row per wallet) and a summary in the terminal. The script paces itself at 2 requests per second.

`sample/uniswap_wallets.example.csv` shows the expected input format (one illustrative row).

## Required keys

| Variable | Required | Purpose |
|---|---|---|
| `WEB3BIO_API_KEY` | No | Raises the Web3.bio rate limit. Works without a key at a low limit. |

Dune access is needed to run the sampling query.

## Tips from running it at scale (from the post)

- Use the per-address endpoint when you need X handles. The batch endpoint returns only each wallet's primary profile and can miss an X handle stored on a Farcaster or Lens profile.
- Do not count the bare `ethereum` record as a match.
- Check the `sources` field and verify before acting on a match.

## Files

| File | Source |
|---|---|
| `dune/uniswap_sample.sql` | Verbatim from the post |
| `web3bio_uniswap_match_rate.js` | Verbatim from the post (line breaks inside string/regex literals restored; logic unchanged) |
| `.env.example` | Placeholder for the optional API key |
| `sample/uniswap_wallets.example.csv` | Illustrative input format |

## Author

Built by [Adil Khan](https://www.scalolabs.com) at [Scalo Labs](https://www.scalolabs.com) · [LinkedIn](https://www.linkedin.com/in/madilkhan) · [All write-ups](https://www.scalolabs.com/blog)

Questions or improvements? Open an issue.

## License

MIT. See [LICENSE](LICENSE).
