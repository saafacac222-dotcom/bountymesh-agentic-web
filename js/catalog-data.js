// Pure immutable catalog data and deterministic scoring rubric for BountyMesh.
// Shared by js/app.js (page UI), site-actions.js, and bridge/bridge-actions.js.
// No DOM references here so this module loads cleanly in browsers, bridge frames, and Node.

export class CatalogData {
  static clock = () => new Date();

  static TRACKS = ["hackathon", "grant", "bounty"];

  static SKILLS = [
    "ai-agents",
    "web-js",
    "security",
    "protocols",
    "webgpu",
    "accessibility",
  ];

  static SCORING_RUBRIC = {
    formula: "expectedValueUsd = round(prizeUsd * winProbability); evPerHour = round(expectedValueUsd / effortHours, 2)",
    competitionMultipliers: {
      Low: "Baseline probability reflects smaller specialized applicant pool.",
      Medium: "Baseline probability reflects moderate specialist competition.",
      High: "Baseline probability reflects broad global developer pool.",
    },
    capacityRule: "Feasible when total allocated hours fit within (daysRemaining / 7) * weeklyHours.",
    privacyGuarantee: "Builder private notes stay in browser memory only and are never returned in catalog reads or forwarded to partner sites.",
    demoDisclaimer: "BountyMesh is a browser-local portfolio planner. Locking a submission plan saves a SHA-256 verifiable receipt in this browser tab only; it does not submit forms or transfer funds externally.",
  };

  static OPPORTUNITIES = [
    {
      id: "oaw-challenge-2027",
      title: "Open Agentic Web Challenge",
      sponsor: "Cognizant AI Lab, MIT NANDA, Mozilla Otari & AWS",
      track: "hackathon",
      prizeUsd: 5000,
      poolUsd: 10000,
      bonusNote: "+ $2,750 Mozilla Otari inference credits for top entries",
      effortHours: 24,
      deadline: "2027-01-11",
      winProbability: 0.24,
      competition: "Medium",
      skills: ["ai-agents", "web-js", "protocols"],
      zeroFee: true,
      noKyc: false,
      settlementRail: "Devpost USD Prize + Otari Credits",
      deliverables: "Public HTTPS static Open Agentic Website passing Stage 1 check_site.mjs, <2 min video, public repo.",
      rules: "Must conform to Worldwide Agentic Web MVP Profile 0.3, run in-browser with BYOK or default router, and require visitor confirmation for irreversible actions.",
      officialUrl: "https://cognizant-agenticweb.devpost.com/",
    },
    {
      id: "otari-open-gateway-grant",
      title: "Mozilla Otari Open-Weight Gateway Microgrant",
      sponsor: "Mozilla.ai Open-Source AI Commons",
      track: "grant",
      prizeUsd: 3500,
      poolUsd: 35000,
      bonusNote: "Includes open-weight router benchmark credits",
      effortHours: 20,
      deadline: "2027-01-28",
      winProbability: 0.32,
      competition: "Low",
      skills: ["ai-agents", "protocols", "web-js"],
      zeroFee: true,
      noKyc: false,
      settlementRail: "Open Collective / Wire Transfer",
      deliverables: "Open-source browser BYOK adapter, CORS diagnostics tool, and reproducible benchmark report.",
      rules: "Apache-2.0 or MIT license required. No vendor-locked proprietary SDK dependencies.",
      officialUrl: "https://otari.ai/",
    },
    {
      id: "webmcp-bridge-bounty",
      title: "WebMCP Cross-Origin Action Bridge Spec Bounty",
      sponsor: "Open Agent Protocol Working Group",
      track: "bounty",
      prizeUsd: 1800,
      poolUsd: 5400,
      bonusNote: "Paid per merged reference implementation",
      effortHours: 10,
      deadline: "2027-01-19",
      winProbability: 0.38,
      competition: "Low",
      skills: ["web-js", "protocols", "security"],
      zeroFee: true,
      noKyc: true,
      settlementRail: "GitHub Sponsors / USDC Escrow",
      deliverables: "Origin-checked iframe MessageChannel bridge + automated Node test suite covering fail-closed origin denial.",
      rules: "Zero runtime dependencies; must work under strict Trusted Types CSP without unsafe-eval.",
      officialUrl: "https://worldwideagenticweb.org/",
    },
    {
      id: "nanda-registry-attestation",
      title: "NANDA AgentFacts Cryptographic Pinning Grant",
      sponsor: "MIT Media Lab NANDA Ecosystem",
      track: "grant",
      prizeUsd: 4000,
      poolUsd: 24000,
      bonusNote: "Co-authorship opportunity on MVP 0.4 verification notes",
      effortHours: 28,
      deadline: "2027-02-05",
      winProbability: 0.28,
      competition: "Low",
      skills: ["security", "protocols", "ai-agents"],
      zeroFee: true,
      noKyc: false,
      settlementRail: "University Grant Disbursement",
      deliverables: "Browser Web Crypto SHA-256 / ECDSA P-256 manifest pinning module + 1-byte tamper detection demo.",
      rules: "Must verify published manifests strictly client-side with zero credential leakage.",
      officialUrl: "https://nandaindex.org/",
    },
    {
      id: "consent-ux-a11y-microgrant",
      title: "Agentic Consent Card Accessibility Microgrant",
      sponsor: "Inclusive Web Agents Collective",
      track: "grant",
      prizeUsd: 1500,
      poolUsd: 12000,
      bonusNote: "Fast-track 10-day review cycle",
      effortHours: 8,
      deadline: "2027-01-16",
      winProbability: 0.42,
      competition: "Low",
      skills: ["accessibility", "web-js"],
      zeroFee: true,
      noKyc: true,
      settlementRail: "Open Collective Grant",
      deliverables: "WCAG AAA keyboard-first consent dialog + screen-reader focus management spec + automated DOM tests.",
      rules: "Confirm dialogs must prevent stray Enter activation and preserve focus inside non-chat page forms.",
      officialUrl: "https://worldwideagenticweb.org/",
    },
    {
      id: "webgpu-zero-key-sprint",
      title: "Local-First WebGPU Browser Inference Sprint",
      sponsor: "Edge AI Open Benchmarks",
      track: "hackathon",
      prizeUsd: 3000,
      poolUsd: 9000,
      bonusNote: "Bonus track for hybrid BYOK + local fallback",
      effortHours: 30,
      deadline: "2027-02-12",
      winProbability: 0.18,
      competition: "High",
      skills: ["webgpu", "ai-agents", "web-js"],
      zeroFee: true,
      noKyc: false,
      settlementRail: "USD Bank Transfer / Prize Escrow",
      deliverables: "Static web app demonstrating tool-calling compatibility across local browser inference and OpenAI-compatible routers.",
      rules: "Must gracefully degrade when WebGPU is unavailable and clearly disclose model latency.",
      officialUrl: "https://worldwideagenticweb.org/",
    },
    {
      id: "sly-data-egress-bounty",
      title: "Private Context (sly_data) Egress Fuzzing Bounty",
      sponsor: "Agentic Web Security Guild",
      track: "bounty",
      prizeUsd: 2400,
      poolUsd: 7200,
      bonusNote: "100% machine-verifiable test harness payout",
      effortHours: 14,
      deadline: "2027-01-24",
      winProbability: 0.34,
      competition: "Medium",
      skills: ["security", "ai-agents"],
      zeroFee: true,
      noKyc: true,
      settlementRail: "USDC / GitHub Sponsors",
      deliverables: "Deterministic test suite catching prompt-injection attempts to exfiltrate browser sly_data across peer hops.",
      rules: "Defensive verification suite only; must follow deny-by-default cross-origin sly_data rules.",
      officialUrl: "https://github.com/cognizant-ai-labs/agentic-web",
    },
    {
      id: "peer-federation-interop-bounty",
      title: "Multi-Origin Peer Federation Interop Suite",
      sponsor: "Worldwide Agentic Web Maintainers",
      track: "bounty",
      prizeUsd: 2200,
      poolUsd: 6600,
      bonusNote: "Featured in community interoperability matrix",
      effortHours: 16,
      deadline: "2027-02-01",
      winProbability: 0.30,
      competition: "Low",
      skills: ["protocols", "web-js", "ai-agents"],
      zeroFee: true,
      noKyc: true,
      settlementRail: "GitHub Sponsors / Invoice",
      deliverables: "Live multi-origin federation demo calling >=2 independent HTTPS Open Agentic Web peers after explicit consent cards.",
      rules: "Must publish CORS-enabled agent-manifest.json, .network.json, and action bridge sharing read-only actions.",
      officialUrl: "https://github.com/cognizant-ai-labs/agentic-web",
    },
  ];

  static SEEDED_PLANS = [
    {
      planId: "BM-2027",
      builderName: "Maya Lin",
      weeklyHours: 16,
      status: "locked",
      version: 1,
      lockedOn: "2026-12-20",
      items: [
        {
          id: "oaw-challenge-2027",
          title: "Open Agentic Web Challenge",
          allocatedHours: 24,
          deadline: "2027-01-11",
          prizeUsd: 5000,
          expectedValueUsd: 1200,
        },
        {
          id: "consent-ux-a11y-microgrant",
          title: "Agentic Consent Card Accessibility Microgrant",
          allocatedHours: 8,
          deadline: "2027-01-16",
          prizeUsd: 1500,
          expectedValueUsd: 630,
        },
      ],
      totalAllocatedHours: 32,
      totalPrizePoolUsd: 6500,
      totalExpectedValueUsd: 1830,
      blendedEvPerHour: 57.19,
      privateNotes: "Internal seeded note: focus on Stage 1 Chrome conformance first.",
    },
  ];

  static opportunityIds() {
    return CatalogData.OPPORTUNITIES.map((item) => item.id);
  }

  static byId(id) {
    return CatalogData.OPPORTUNITIES.find((item) => item.id === id) || null;
  }

  static todayInfo() {
    const now = CatalogData.clock();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const iso = `${year}-${month}-${day}`;
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const label = `${weekdays[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${year}`;
    return { iso, label };
  }

  static formatUsd(amount) {
    const rounded = Math.round(Number(amount) || 0);
    return `$${rounded.toLocaleString("en-US")}`;
  }

  static formatRate(rate) {
    const value = Number(rate) || 0;
    return `$${value.toFixed(2)}/hr`;
  }
}
