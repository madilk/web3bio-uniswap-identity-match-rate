// Measure how many wallets in a CSV resolve to a Web3.bio identity and an X handle.
// This is the script behind the Uniswap experiment in the blog post.
//
// Usage (Node 18+, no dependencies):
//   node web3bio_uniswap_match_rate.js uniswap_wallets.csv
//   node web3bio_uniswap_match_rate.js uniswap_wallets.csv --limit 10
//
// Input:  CSV with columns wallet,swaps,volume_usd (the Dune export).
// Output: <input>_web3bio.csv, one row per wallet, plus a summary in the terminal.
// Optional: WEB3BIO_API_KEY=... for a higher rate limit (or `node --env-file=.env ...`).
//
// Source: verbatim from the blog post
// https://www.scalolabs.com/blog/web3-analytics/from-wallets-to-people-web3bio-api-web3-identity-graph
// Only change: line breaks inside string/regex literals that the blog's page
// rendering had collapsed ("\n", "\r?\n") were restored. Logic is unchanged.

const fs = require("fs");

const BASE_URL = "https://api.web3.bio";
const REQUESTS_PER_SECOND = 2;
const MAX_RETRIES = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchProfiles(address) {
  const headers = { Accept: "application/json" };
  if (process.env.WEB3BIO_API_KEY) {
    headers["X-API-KEY"] = `Bearer ${process.env.WEB3BIO_API_KEY}`;
  }

  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetch(`${BASE_URL}/profile/${address.toLowerCase()}`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        await sleep(2 ** attempt * 1000);
        continue;
      }
      throw err;
    }

    if ((response.status === 429 || response.status >= 500) && attempt < MAX_RETRIES) {
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * 2000);
      continue;
    }
    if (response.status === 404) {
      return [];
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }
}

function summarize(row, profiles) {
  // Every address has a bare "ethereum" record, so only named profiles count as an identity.
  const named = profiles.filter((p) => p.platform !== "ethereum");
  const xHandles = new Set(
    profiles
      .map((p) => p.links?.twitter?.handle?.replace(/^[@/]+/, "").toLowerCase())
      .filter(Boolean),
  );
  return {
    ...row,
    has_profile: named.length > 0,
    platforms: [...new Set(named.map((p) => p.platform))].sort().join(";"),
    x_handle: [...xHandles].sort().join(";"),
  };
}

function readWallets(csvPath) {
  const [header, ...lines] = fs.readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
  const columns = header.split(",");
  return lines.map((line) => {
    const values = line.split(",");
    const row = Object.fromEntries(columns.map((c, i) => [c, values[i]]));
    return { wallet: row.wallet, swaps: Number(row.swaps), volume_usd: Number(row.volume_usd) };
  });
}

function percent(count, total) {
  return total ? `${((100 * count) / total).toFixed(1)}%` : "-";
}

async function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error("Usage: node web3bio_uniswap_match_rate.js <wallets.csv> [--limit N]");
    process.exit(1);
  }
  const limitIndex = process.argv.indexOf("--limit");
  let rows = readWallets(csvPath);
  if (limitIndex > -1) {
    rows = rows.slice(0, Number(process.argv[limitIndex + 1]));
  }

  const results = [];
  let errors = 0;
  for (const [i, row] of rows.entries()) {
    try {
      results.push(summarize(row, await fetchProfiles(row.wallet)));
    } catch (err) {
      errors++;
      console.error(`\n  error on ${row.wallet}: ${err.message}`);
    }
    process.stdout.write(`\r${i + 1}/${rows.length} checked`);
    await sleep(1000 / REQUESTS_PER_SECOND);
  }
  console.log();

  const outPath = csvPath.replace(/\.csv$/i, "") + "_web3bio.csv";
  const columns = ["wallet", "swaps", "volume_usd", "has_profile", "platforms", "x_handle"];
  fs.writeFileSync(outPath, [columns.join(","), ...results.map((r) => columns.map((c) => r[c]).join(","))].join("\n") + "\n");

  const total = results.length;
  const withProfile = results.filter((r) => r.has_profile).length;
  const withX = results.filter((r) => r.x_handle).length;
  const platformCounts = {};
  for (const r of results) {
    for (const p of r.platforms.split(";").filter(Boolean)) {
      platformCounts[p] = (platformCounts[p] || 0) + 1;
    }
  }

  console.log(`\nWallets checked:      ${total} (${errors} errors)`);
  console.log(`Any Web3.bio profile: ${withProfile} (${percent(withProfile, total)})`);
  console.log(`Linked X handle:      ${withX} (${percent(withX, total)})`);
  console.log("By platform:");
  for (const [platform, count] of Object.entries(platformCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${platform.padEnd(12)} ${String(count).padStart(4)} (${percent(count, total)})`);
  }

  const buckets = [
    ["Under $100", 0, 100],
    ["$100 - $1k", 100, 1_000],
    ["$1k - $10k", 1_000, 10_000],
    ["$10k and up", 10_000, Infinity],
  ];
  console.log("By 30-day volume:");
  for (const [label, low, high] of buckets) {
    const bucket = results.filter((r) => r.volume_usd >= low && r.volume_usd < high);
    const profiles = bucket.filter((r) => r.has_profile).length;
    const xs = bucket.filter((r) => r.x_handle).length;
    console.log(`  ${label.padEnd(12)} ${String(bucket.length).padStart(4)} wallets, profile ${profiles} (${percent(profiles, bucket.length)}), X ${xs}`);
  }
  console.log(`\nSaved ${outPath}`);
}

main();
