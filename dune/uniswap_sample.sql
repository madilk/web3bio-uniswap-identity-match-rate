-- Dune SQL (Trino). Verbatim from the blog post:
-- https://www.scalolabs.com/blog/web3-analytics/from-wallets-to-people-web3bio-api-web3-identity-graph
--
-- Samples 300 Uniswap (Ethereum) wallets from the last 30 days.
-- Wallets with more than 100 swaps are dropped to filter out bots and MEV searchers.
-- Ordering by xxhash64(wallet) instead of a random function means anyone running
-- the query gets the same 300 wallets.
-- Export the result as CSV with columns: wallet, swaps, volume_usd

WITH wallets AS (
  SELECT
    tx_from AS wallet,
    COUNT(*) AS swaps,
    SUM(amount_usd) AS volume_usd
  FROM dex.trades
  WHERE blockchain = 'ethereum'
    AND project = 'uniswap'
    AND block_time >= NOW() - INTERVAL '30' DAY
  GROUP BY 1
)
SELECT wallet, swaps, volume_usd
FROM wallets
WHERE swaps <= 100
ORDER BY xxhash64(wallet)
LIMIT 300
