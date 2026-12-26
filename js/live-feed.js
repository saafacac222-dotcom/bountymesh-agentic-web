// Opt-in Live GitHub Public Bounties Feed (CORS-enabled GitHub REST Search API).
// CRITICAL: NEVER called automatically on page load! Strictly triggered by explicit visitor click.
// Uses credentials: "omit", zero API keys, zero sly_data, and NEVER fabricates dollar prizes.

export const LIVE_GITHUB_SEARCH_URL =
  "https://api.github.com/search/issues?q=state:open+label:bounty+is:issue&sort=updated&per_page=10";

const MIRROR_REPO_PATTERNS = [
  /bounty-board/i,
  /bounty-plaza/i,
  /bounty-aggregator/i,
];

/**
 * Flag potential mirror/scraper aggregator repos or heavily commented issues honestly so
 * builders inspect the upstream repo directly before investing effort.
 */
export function assessLiveIssueSignal(repo, comments) {
  const warnings = [];
  if (MIRROR_REPO_PATTERNS.some((rx) => rx.test(String(repo || "")))) {
    warnings.push("Aggregator mirror — verify upstream repo");
  }
  if (Number(comments) >= 50) {
    warnings.push(`High competition (${comments} comments)`);
  }
  return warnings;
}

const KNOWN_SKILL_KEYWORDS = [
  { tag: "ai-agents", pattern: /\b(agent|llm|ai|mcp|rag|openai|langchain|model)\b/i },
  { tag: "web-js", pattern: /\b(js|javascript|typescript|ts|react|next|vue|html|css|browser|node|frontend)\b/i },
  { tag: "security", pattern: /\b(security|audit|crypto|cve|auth|xss|csrf|vuln|wallet|zk)\b/i },
  { tag: "protocols", pattern: /\b(protocol|spec|rpc|http|cors|oauth|api|sdk|rfc|bridge)\b/i },
  { tag: "webgpu", pattern: /\b(webgpu|wasm|gpu|cuda|shader|webgl)\b/i },
  { tag: "accessibility", pattern: /\b(a11y|accessibility|aria|wcag|screen.?reader)\b/i },
];

/**
 * Extract an explicit USD amount mentioned in a GitHub issue title or labels (e.g., "$500", "$1,250 USD", "250 USDC").
 * Returns null if no unambiguous dollar figure appears — NEVER invents a prize amount!
 *
 * :param title: Issue title string.
 * :param labelNames: Array of issue label name strings.
 * :return: Integer USD amount or null.
 */
export function extractExplicitUsd(title, labelNames = []) {
  const haystack = `${String(title || "")} ${labelNames.join(" ")}`;
  // Match $1,500 or $500 or 500 USD / 500 USDC (require realistic $10..$250,000 range).
  const dollarMatch = /\$\s*([1-9][0-9]{0,2}(?:,[0-9]{3})+|[1-9][0-9]{1,5})(?:\.[0-9]{1,2})?\b/.exec(haystack);
  if (dollarMatch) {
    const val = Number(dollarMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val >= 10 && val <= 250000) {
      return Math.round(val);
    }
  }
  const currencyMatch = /\b([1-9][0-9]{0,2}(?:,[0-9]{3})+|[1-9][0-9]{1,5})\s*(?:USD|USDC|USDT)\b/i.exec(haystack);
  if (currencyMatch) {
    const val = Number(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val >= 10 && val <= 250000) {
      return Math.round(val);
    }
  }
  return null;
}

/**
 * Parse a GitHub Search Issues API response payload into transparent live opportunity cards.
 *
 * :param payload: Parsed JSON from https://api.github.com/search/issues.
 * :param options: Optional {defaultEffortHours, defaultWinProbability}.
 * :return: Array of normalized live opportunity objects.
 */
export function parseLiveGithubIssues(payload, options = {}) {
  const rawItems = Array.isArray(payload?.items) ? payload.items : [];
  const defaultEffortHours = Number.isInteger(options.defaultEffortHours) && options.defaultEffortHours >= 1
    ? options.defaultEffortHours
    : 8;
  const defaultWinProbability = typeof options.defaultWinProbability === "number"
    && options.defaultWinProbability > 0 && options.defaultWinProbability <= 1
    ? options.defaultWinProbability
    : 0.25;

  const parsed = [];
  for (const issue of rawItems) {
    if (!issue || !issue.html_url || !issue.title) continue;
    const labelNames = Array.isArray(issue.labels)
      ? issue.labels.map((l) => (typeof l === "string" ? l : String(l?.name || ""))).filter(Boolean)
      : [];
    const repoMatch = /^https:\/\/github\.com\/([^/]+\/[^/]+)\//.exec(String(issue.html_url));
    const repo = repoMatch ? repoMatch[1] : "github/public-repo";
    const updatedIso = typeof issue.updated_at === "string" ? issue.updated_at.slice(0, 10) : "Recent";
    const explicitUsd = extractExplicitUsd(issue.title, labelNames);

    const detectedSkills = [];
    const skillText = `${issue.title} ${repo} ${labelNames.join(" ")}`;
    for (const rule of KNOWN_SKILL_KEYWORDS) {
      if (rule.pattern.test(skillText)) detectedSkills.push(rule.tag);
    }
    if (detectedSkills.length === 0) {
      detectedSkills.push("web-js");
    }

    const expectedValueUsd = explicitUsd !== null
      ? Math.round(explicitUsd * defaultWinProbability)
      : null;
    const evPerHour = expectedValueUsd !== null
      ? Number((expectedValueUsd / defaultEffortHours).toFixed(2))
      : null;

    parsed.push({
      id: `gh-${issue.id || parsed.length + 1}`,
      live: true,
      source: "LIVE GITHUB API",
      title: String(issue.title).trim(),
      sponsor: repo,
      track: "bounty",
      prizeUsd: explicitUsd,
      prizeDisplay: explicitUsd !== null ? `$${explicitUsd.toLocaleString("en-US")} (parsed)` : "Unpriced / Check issue",
      effortHours: defaultEffortHours,
      effortLabel: `${defaultEffortHours}h (user heuristic)`,
      winProbability: defaultWinProbability,
      winProbabilityPct: `${Math.round(defaultWinProbability * 100)}% (heuristic)`,
      expectedValueUsd: expectedValueUsd,
      expectedValueDisplay: expectedValueUsd !== null
        ? `$${expectedValueUsd.toLocaleString("en-US")} (est.)`
        : "Unpriced / Check issue",
      evPerHour: evPerHour,
      evPerHourDisplay: evPerHour !== null ? `$${evPerHour.toFixed(2)}/hr` : "Unpriced",
      updatedAt: updatedIso,
      comments: Number(issue.comments) || 0,
      signalWarnings: assessLiveIssueSignal(repo, issue.comments),
      labels: labelNames.slice(0, 5),
      skills: detectedSkills,
      zeroFee: true,
      noKyc: true,
      settlementRail: "Public GitHub Issue (verify sponsor payout terms)",
      deliverables: `Open GitHub issue #${issue.number || "?"} in ${repo} · Updated ${updatedIso} · ${Number(issue.comments) || 0} comments.`,
      officialUrl: String(issue.html_url),
    });
  }

  return parsed.sort((a, b) => {
    const evA = a.evPerHour === null ? -1 : a.evPerHour;
    const evB = b.evPerHour === null ? -1 : b.evPerHour;
    return evB - evA || String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}

/**
 * Opt-in fetch of live public GitHub bounty issues using credentials: "omit".
 * Handles offline errors and GitHub API rate limits (HTTP 403/429) gracefully without throwing.
 *
 * :param options: Optional {fetchImpl, url, defaultEffortHours, defaultWinProbability}.
 * :return: Promise<{ok, source, fetchedAt, count, items, reason?, rateLimited?}>
 */
export async function fetchLiveGithubBounties(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const url = options.url || LIVE_GITHUB_SEARCH_URL;
  if (typeof fetchImpl !== "function") {
    return {
      ok: false,
      source: "CURATED SNAPSHOT",
      reason: "Browser fetch API is unavailable; showing curated snapshot.",
      items: [],
    };
  }
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      credentials: "omit",
      headers: {
        Accept: "application/vnd.github+json",
      },
    });
    if (res.status === 403 || res.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        source: "CURATED SNAPSHOT",
        reason: `GitHub public search API rate limit reached (HTTP ${res.status}). Falling back cleanly to the Curated Snapshot — retry in ~60s.`,
        items: [],
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        source: "CURATED SNAPSHOT",
        reason: `GitHub API answered HTTP ${res.status}. Showing Curated Snapshot instead.`,
        items: [],
      };
    }
    const payload = await res.json();
    const items = parseLiveGithubIssues(payload, options);
    return {
      ok: true,
      source: "LIVE GITHUB API",
      fetchedAt: new Date().toISOString(),
      origin: "https://api.github.com",
      count: items.length,
      items,
    };
  } catch (err) {
    return {
      ok: false,
      source: "CURATED SNAPSHOT",
      reason: `Could not reach https://api.github.com (${err.message}). Showing Curated Snapshot instead.`,
      items: [],
    };
  }
}