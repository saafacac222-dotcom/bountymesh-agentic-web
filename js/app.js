// Main page controller for BountyMesh.
// Exports App.page as the single source of truth shared by manual UI controls,
// site-actions.js, and site.js confirmation previews.
// Uses pure DOM element creation (zero innerHTML) and id lookups so it runs cleanly
// in both strict Trusted Types browsers and Node StubDocument tests.
import { CatalogData } from "./catalog-data.js";
import { PortfolioEngine } from "./portfolio-engine.js";
import { fetchLiveGithubBounties } from "./live-feed.js";
import { ReceiptCrypto } from "./receipt-crypto.js";

const DEFAULT_PARTNER_LINKS = [
  { name: "Deadline Desk", url: "https://deadline-desk-agent.pages.dev/" },
  { name: "Bounty Desk", url: "https://jdz-green.github.io/bounty-desk/" },
];

export class BountyMeshPage {
  constructor() {
    this.engine = new PortfolioEngine();
    this.filters = {
      track: "",
      skill: "",
      maxHours: "",
      minPrizeUsd: "",
      zeroFeeOnly: false,
      noKycOnly: false,
    };
    this.weeklyHours = 15;
    this.inspectedPlan = null;
    this.listeners = [];
    this.feedSource = "CURATED SNAPSHOT";
    this.liveOpportunities = [];
    this.liveFeedFetchedAt = null;
    this.liveFeedError = null;
    this.liveHeuristics = { defaultEffortHours: 8, defaultWinProbability: 0.25 };
    this.signedReceipts = new Map();
    this.bindUi();
    this.renderAll();
  }

  /**
   * Register a listener notified whenever page state changes.
   *
   * :param fn: Callback receiving an event name and detail object.
   */
  onChange(fn) {
    if (typeof fn === "function") {
      this.listeners.push(fn);
    }
  }

  notify(eventName, detail = {}) {
    for (const fn of this.listeners) {
      try {
        fn(eventName, detail);
      } catch (_err) {
        // Keep page operations resilient to UI observer errors.
      }
    }
  }

  el(id) {
    if (typeof document === "undefined") return null;
    return document.getElementById(id);
  }

  /**
   * Bind manual page controls. All handlers delegate to the exact same methods wrapped by
   * site-actions.js so manual actions and agent actions enforce identical rules.
   */
  bindUi() {
    const trackEl = this.el("filter-track");
    const skillEl = this.el("filter-skill");
    const maxHoursEl = this.el("filter-max-hours");
    const minPrizeEl = this.el("filter-min-prize");
    const zeroFeeEl = this.el("filter-zero-fee");
    const noKycEl = this.el("filter-no-kyc");
    const resetFiltersBtn = this.el("filter-reset");

    const applyFilters = () => {
      this.filters = {
        track: trackEl ? trackEl.value : "",
        skill: skillEl ? skillEl.value : "",
        maxHours: maxHoursEl ? maxHoursEl.value : "",
        minPrizeUsd: minPrizeEl ? minPrizeEl.value : "",
        zeroFeeOnly: Boolean(zeroFeeEl && zeroFeeEl.checked),
        noKycOnly: Boolean(noKycEl && noKycEl.checked),
      };
      this.renderCatalog();
    };

    trackEl?.addEventListener("change", applyFilters);
    skillEl?.addEventListener("change", applyFilters);
    maxHoursEl?.addEventListener("input", applyFilters);
    minPrizeEl?.addEventListener("input", applyFilters);
    zeroFeeEl?.addEventListener("change", applyFilters);
    noKycEl?.addEventListener("change", applyFilters);
    resetFiltersBtn?.addEventListener("click", () => {
      if (trackEl) trackEl.value = "";
      if (skillEl) skillEl.value = "";
      if (maxHoursEl) maxHoursEl.value = "";
      if (minPrizeEl) minPrizeEl.value = "";
      if (zeroFeeEl) zeroFeeEl.checked = false;
      if (noKycEl) noKycEl.checked = false;
      applyFilters();
    });

    const weeklyEl = this.el("plan-weekly-hours");
    weeklyEl?.addEventListener("input", () => {
      const parsed = Number(weeklyEl.value);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 80) {
        this.weeklyHours = parsed;
        this.renderShortlist();
      }
    });

    const lockForm = this.el("lock-plan-form");
    lockForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const builderEl = this.el("plan-builder-name");
      const hoursEl = this.el("plan-weekly-hours");
      const notesEl = this.el("plan-private-notes");
      const res = this.lockSubmissionPlan({
        builderName: builderEl ? builderEl.value : "",
        weeklyHours: hoursEl ? Number(hoursEl.value) : this.weeklyHours,
        expectedVersion: this.engine.version,
        privateNotes: notesEl ? notesEl.value : "",
      });
      if (!res.ok) {
        this.showLockError(res.reason);
        if (res.field === "builderName") builderEl?.focus();
        if (res.field === "weeklyHours") hoursEl?.focus();
        return;
      }
      if (notesEl) notesEl.value = "";
      this.el("receipt-card")?.focus();
      // Automatically sign newly locked plan receipt with ephemeral non-extractable ECDSA P-256 key.
      void this.signPlanReceipt(res.plan.planId);
    });

    const fetchLiveBtn = this.el("fetch-live-github-btn");
    fetchLiveBtn?.addEventListener("click", () => {
      void this.fetchLiveOpportunities();
    });

    const useCuratedBtn = this.el("use-curated-feed-btn");
    useCuratedBtn?.addEventListener("click", () => {
      this.feedSource = "CURATED SNAPSHOT";
      this.liveFeedError = null;
      this.renderFeedBanner();
      this.renderCatalog();
    });

    const liveHoursEl = this.el("live-heuristic-hours");
    const liveProbEl = this.el("live-heuristic-prob");
    const recomputeLiveHeuristics = () => {
      const h = Number(liveHoursEl ? liveHoursEl.value : 8);
      const pPct = Number(liveProbEl ? liveProbEl.value : 25);
      if (Number.isInteger(h) && h >= 1 && h <= 200) {
        this.liveHeuristics.defaultEffortHours = h;
      }
      if (Number.isFinite(pPct) && pPct >= 1 && pPct <= 100) {
        this.liveHeuristics.defaultWinProbability = pPct / 100;
      }
      if (this.liveOpportunities.length > 0) {
        this.liveOpportunities = this.liveOpportunities.map((item) => {
          const effortHours = this.liveHeuristics.defaultEffortHours;
          const winProbability = this.liveHeuristics.defaultWinProbability;
          const expectedValueUsd = item.prizeUsd !== null ? Math.round(item.prizeUsd * winProbability) : null;
          const evPerHour = expectedValueUsd !== null ? Number((expectedValueUsd / effortHours).toFixed(2)) : null;
          return {
            ...item,
            effortHours,
            effortLabel: `${effortHours}h (user heuristic)`,
            winProbability,
            winProbabilityPct: `${Math.round(winProbability * 100)}% (heuristic)`,
            expectedValueUsd,
            expectedValueDisplay: expectedValueUsd !== null
              ? `$${expectedValueUsd.toLocaleString("en-US")} (est.)`
              : "Unpriced / Check issue",
            evPerHour,
            evPerHourDisplay: evPerHour !== null ? `$${evPerHour.toFixed(2)}/hr` : "Unpriced",
          };
        });
        this.renderCatalog();
      }
    };
    liveHoursEl?.addEventListener("input", recomputeLiveHeuristics);
    liveProbEl?.addEventListener("input", recomputeLiveHeuristics);

    const signReceiptBtn = this.el("receipt-sign-btn");
    signReceiptBtn?.addEventListener("click", () => {
      if (this.engine.latestPlanId) {
        void this.signPlanReceipt(this.engine.latestPlanId);
      }
    });

    const exportReceiptBtn = this.el("receipt-export-btn");
    exportReceiptBtn?.addEventListener("click", () => {
      const planId = this.engine.latestPlanId;
      const env = planId ? this.signedReceipts.get(planId) : null;
      if (!env) return;
      const json = JSON.stringify(env, null, 2);
      const inputEl = this.el("receipt-verify-input");
      if (inputEl) inputEl.value = json;
      const preEl = this.el("receipt-export-json");
      if (preEl) {
        preEl.textContent = json;
        preEl.hidden = false;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).catch(() => {});
      }
      this.notify("receipt.exported", { planId, algorithm: env.algorithm });
    });

    const verifyReceiptBtn = this.el("receipt-verify-btn");
    verifyReceiptBtn?.addEventListener("click", () => {
      const inputEl = this.el("receipt-verify-input");
      void this.verifyReceiptText(inputEl ? inputEl.value : "");
    });

    const tamperReceiptBtn = this.el("receipt-tamper-btn");
    tamperReceiptBtn?.addEventListener("click", () => {
      const planId = this.engine.latestPlanId;
      const inputEl = this.el("receipt-verify-input");
      let sourceEnv = null;
      if (inputEl && inputEl.value.trim()) {
        try {
          sourceEnv = JSON.parse(inputEl.value);
        } catch (_err) {
          sourceEnv = null;
        }
      }
      if (!sourceEnv && planId) {
        sourceEnv = this.signedReceipts.get(planId) || null;
      }
      if (!sourceEnv) return;
      const tampered = ReceiptCrypto.tamperFlipOneByte(sourceEnv);
      const tamperedJson = JSON.stringify(tampered, null, 2);
      if (inputEl) inputEl.value = tamperedJson;
      void this.verifyReceiptText(tamperedJson);
    });

    const lookupForm = this.el("lookup-plan-form");
    lookupForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const idEl = this.el("lookup-plan-id");
      const builderEl = this.el("lookup-builder-name");
      const res = this.inspectPlan(
        idEl ? idEl.value : "",
        builderEl ? builderEl.value : ""
      );
      if (!res.ok) {
        this.inspectedPlan = null;
        this.showLookupError(res.reason);
        this.renderLookupResult();
        idEl?.focus();
        return;
      }
      this.clearLookupError();
      this.inspectedPlan = res;
      this.renderLookupResult();
    });

    const withdrawBtn = this.el("lookup-withdraw-btn");
    withdrawBtn?.addEventListener("click", () => {
      if (!this.inspectedPlan || !this.inspectedPlan.plan) return;
      const plan = this.inspectedPlan.plan;
      const res = this.withdrawSubmissionPlan(plan.planId, plan.builderName, plan.version);
      if (!res.ok) {
        this.showLookupError(res.reason);
        return;
      }
      this.clearLookupError();
      this.inspectedPlan = this.inspectPlan(plan.planId, plan.builderName);
      this.renderLookupResult();
    });
  }

  /**
   * Collect page facts from the live DOM (or defaults in non-DOM contexts).
   */
  readPageFacts() {
    const scopeEl = this.el("page-scope-note");
    const deadlineLink = this.el("partner-link-deadline-desk");
    const bountyLink = this.el("partner-link-bounty-desk");
    const partnerLinks = [];
    if (deadlineLink && (deadlineLink.href || deadlineLink.getAttribute("href"))) {
      partnerLinks.push({
        name: (deadlineLink.textContent || "Deadline Desk").trim(),
        url: deadlineLink.href || deadlineLink.getAttribute("href"),
      });
    }
    if (bountyLink && (bountyLink.href || bountyLink.getAttribute("href"))) {
      partnerLinks.push({
        name: (bountyLink.textContent || "Bounty Desk").trim(),
        url: bountyLink.href || bountyLink.getAttribute("href"),
      });
    }
    return {
      siteName: "BountyMesh",
      scopeNote: (scopeEl && scopeEl.textContent.trim()) || CatalogData.SCORING_RUBRIC.demoDisclaimer,
      sampleLockedPlanHint: "Demo plan BM-2027 under builder name Maya Lin can be inspected or withdrawn in this tab.",
      partnerLinks: partnerLinks.length ? partnerLinks : DEFAULT_PARTNER_LINKS.slice(),
    };
  }

  /**
   * Read-only snapshot of catalog, rubric, page facts, shortlist (with version), and latest
   * tab-created plan. Never exposes other visitors' seeded plans or private notes.
   *
   * :return: Plain JSON state object.
   */
  getState() {
    return {
      today: CatalogData.todayInfo(),
      catalog: PortfolioEngine.publicCatalog(),
      rubric: CatalogData.SCORING_RUBRIC,
      pageFacts: this.readPageFacts(),
      shortlist: this.engine.shortlistSnapshot(this.weeklyHours),
      latestPlan: this.engine.latestTabPlan(),
    };
  }

  searchOpportunities(filters = {}) {
    return this.engine.searchOpportunities(filters);
  }

  evaluateRoi(opportunityIds, weeklyHours = this.weeklyHours) {
    const hours = weeklyHours === undefined || weeklyHours === null ? this.weeklyHours : weeklyHours;
    return this.engine.evaluateRoi(opportunityIds, hours);
  }

  addToShortlist(id, allocatedHours = null) {
    this.clearLockError();
    const res = this.engine.addToShortlist(id, allocatedHours);
    if (res.ok) {
      this.renderCatalog();
      this.renderShortlist();
      this.notify("shortlist.updated", res);
    }
    return res;
  }

  updateShortlist(updates) {
    this.clearLockError();
    const res = this.engine.updateShortlist(updates);
    if (res.ok) {
      this.renderCatalog();
      this.renderShortlist();
      this.notify("shortlist.updated", res);
    }
    return res;
  }

  checkLockPlan(args = {}) {
    return this.engine.checkLockPlan(args);
  }

  lockSubmissionPlan(args = {}) {
    this.clearLockError();
    const res = this.engine.lockSubmissionPlan(args);
    if (res.ok) {
      this.weeklyHours = res.plan.weeklyHours;
      this.renderShortlist();
      this.renderLatestReceipt();
      this.notify("plan.locked", res.plan);
      // In browser environments with SubtleCrypto, sign the new receipt asynchronously.
      if (typeof window !== "undefined" && globalThis.crypto?.subtle) {
        void this.signPlanReceipt(res.plan.planId);
      }
    }
    return res;
  }

  /**
   * Opt-in fetch of live public GitHub bounty issues (strictly visitor-initiated).
   *
   * :param options: Optional overrides (e.g. fetchImpl for tests).
   * :return: Promise of fetch result object.
   */
  async fetchLiveOpportunities(options = {}) {
    const btn = this.el("fetch-live-github-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Fetching api.github.com…";
    }
    try {
      const res = await fetchLiveGithubBounties({
        ...this.liveHeuristics,
        ...options,
      });
      if (res.ok) {
        this.feedSource = "LIVE GITHUB API";
        this.liveOpportunities = res.items;
        this.liveFeedFetchedAt = res.fetchedAt;
        this.liveFeedError = null;
        this.notify("feed.live_loaded", {
          origin: res.origin,
          count: res.count,
          fetchedAt: res.fetchedAt,
        });
      } else {
        this.feedSource = "CURATED SNAPSHOT";
        this.liveFeedError = res.reason;
        this.notify("feed.live_fallback", { reason: res.reason });
      }
      this.renderFeedBanner();
      this.renderCatalog();
      return res;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Fetch Live GitHub Bounties";
      }
    }
  }

  /**
   * Sign a locked plan receipt in browser memory with an ephemeral non-extractable ECDSA P-256 key.
   *
   * :param planId: Plan ID created in this tab.
   * :return: Signed receipt envelope or null.
   */
  async signPlanReceipt(planId) {
    const local = this.engine.localReceipt(planId);
    if (!local) return null;
    try {
      const envelope = await ReceiptCrypto.signLocalReceipt(local);
      this.signedReceipts.set(planId, envelope);
      const inputEl = this.el("receipt-verify-input");
      if (inputEl) {
        inputEl.value = JSON.stringify(envelope, null, 2);
      }
      this.renderLatestReceipt();
      await this.verifyReceiptText(JSON.stringify(envelope));
      this.notify("receipt.signed", {
        planId,
        algorithm: envelope.algorithm,
        keyThumbprint: envelope.keyThumbprint,
      });
      return envelope;
    } catch (err) {
      const verdictEl = this.el("receipt-verify-verdict");
      if (verdictEl) {
        verdictEl.hidden = false;
        verdictEl.className = "verify-verdict verify-invalid";
        verdictEl.textContent = `Signing unavailable: ${err.message}`;
      }
      return null;
    }
  }

  /**
   * Verify any pasted or exported ECDSA P-256 signed receipt JSON and render the verdict.
   *
   * :param jsonText: Signed receipt JSON string.
   * :return: Promise<{valid, status, reason, details}>
   */
  async verifyReceiptText(jsonText) {
    const res = await ReceiptCrypto.verifySignedReceipt(jsonText);
    const verdictEl = this.el("receipt-verify-verdict");
    if (verdictEl) {
      verdictEl.hidden = false;
      verdictEl.className = res.valid ? "verify-verdict verify-valid" : "verify-verdict verify-invalid";
      verdictEl.textContent = `${res.status} — ${res.reason}`;
    }
    this.notify("receipt.verified", { valid: res.valid, status: res.status });
    return res;
  }

  inspectPlan(planId, builderName) {
    return this.engine.inspectPlan(planId, builderName);
  }

  checkWithdrawPlan(planId, builderName, expectedVersion) {
    return this.engine.checkWithdrawPlan(planId, builderName, expectedVersion);
  }

  withdrawSubmissionPlan(planId, builderName, expectedVersion) {
    this.clearLookupError();
    const res = this.engine.withdrawSubmissionPlan(planId, builderName, expectedVersion);
    if (res.ok) {
      this.inspectedPlan = this.engine.inspectPlan(planId, builderName);
      this.renderLatestReceipt();
      this.renderLookupResult();
      this.notify("plan.withdrawn", res.plan);
    }
    return res;
  }

  showLockError(message) {
    const box = this.el("lock-error");
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
  }

  clearLockError() {
    const box = this.el("lock-error");
    if (!box) return;
    box.textContent = "";
    box.hidden = true;
  }

  showLookupError(message) {
    const box = this.el("lookup-error");
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
  }

  clearLookupError() {
    const box = this.el("lookup-error");
    if (!box) return;
    box.textContent = "";
    box.hidden = true;
  }

  renderAll() {
    const dateBadge = this.el("today-date-badge");
    if (dateBadge) {
      const today = CatalogData.todayInfo();
      dateBadge.textContent = `Today: ${today.label}`;
    }
    this.renderFeedBanner();
    this.renderCatalog();
    this.renderShortlist();
    this.renderLatestReceipt();
    this.renderLookupResult();
  }

  renderFeedBanner() {
    const badgeEl = this.el("feed-source-badge");
    const bannerEl = this.el("live-feed-banner");
    const curatedBtn = this.el("use-curated-feed-btn");
    const heuristicsRow = this.el("live-heuristics-row");
    const isLive = this.feedSource === "LIVE GITHUB API";

    if (badgeEl) {
      badgeEl.textContent = this.feedSource;
      badgeEl.className = isLive ? "pill pill-live" : "pill pill-neutral";
    }
    if (curatedBtn) {
      curatedBtn.hidden = !isLive;
    }
    if (heuristicsRow) {
      heuristicsRow.hidden = !isLive;
    }
    if (bannerEl) {
      if (this.liveFeedError) {
        bannerEl.className = "alert-warn";
        bannerEl.textContent = this.liveFeedError;
        bannerEl.hidden = false;
      } else if (isLive) {
        bannerEl.className = "alert-live";
        bannerEl.textContent = `Showing ${this.liveOpportunities.length} live open GitHub issues from https://api.github.com (fetched ${this.liveFeedFetchedAt ? this.liveFeedFetchedAt.slice(11, 19) + " UTC" : "just now"}, credentials: "omit", zero BYOK key or sly_data sent). Unpriced issues are never fabricated — adjust heuristics below or verify terms on GitHub.`;
        bannerEl.hidden = false;
      } else {
        bannerEl.textContent = "";
        bannerEl.hidden = true;
      }
    }
  }

  renderCatalog() {
    const container = this.el("catalog-list");
    const countEl = this.el("catalog-count");
    if (!container) return;

    if (this.feedSource === "LIVE GITHUB API") {
      const f = this.filters;
      const maxHours = f.maxHours !== "" && f.maxHours !== null ? Number(f.maxHours) : null;
      const minPrize = f.minPrizeUsd !== "" && f.minPrizeUsd !== null ? Number(f.minPrizeUsd) : null;
      const filtered = this.liveOpportunities.filter((item) => {
        if (f.track && item.track !== f.track) return false;
        if (f.skill && !item.skills.includes(f.skill)) return false;
        if (maxHours !== null && Number.isFinite(maxHours) && item.effortHours > maxHours) return false;
        if (minPrize !== null && Number.isFinite(minPrize) && (item.prizeUsd === null || item.prizeUsd < minPrize)) return false;
        return true;
      });
      if (countEl) {
        countEl.textContent = `${filtered.length} of ${this.liveOpportunities.length} live GitHub bounties`;
      }
      const nodes = [];
      if (filtered.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No live GitHub issues match the active filters. Reset filters or switch back to the Curated Snapshot.";
        nodes.push(empty);
      } else {
        for (const item of filtered) {
          nodes.push(this.buildLiveOpportunityCard(item));
        }
      }
      container.replaceChildren(...nodes);
      return;
    }

    const search = this.engine.searchOpportunities(this.filters);
    const items = search.ok ? search.matches : PortfolioEngine.publicCatalog();
    const shortlistedIds = new Set(this.engine.shortlist.map((s) => s.id));

    if (countEl) {
      countEl.textContent = `${items.length} of ${CatalogData.OPPORTUNITIES.length} opportunities`;
    }

    const nodes = [];
    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No opportunities match the active filters. Reset filters to see all 8 curated opportunities.";
      nodes.push(empty);
    } else {
      for (const item of items) {
        nodes.push(this.buildOpportunityCard(item, shortlistedIds.has(item.id)));
      }
    }
    container.replaceChildren(...nodes);
  }

  buildLiveOpportunityCard(item) {
    const card = document.createElement("article");
    card.className = "opp-card opp-card-live";
    card.setAttribute("data-opp-id", item.id);

    const head = document.createElement("div");
    head.className = "opp-head";

    const badgeRow = document.createElement("div");
    badgeRow.className = "badge-row";

    const liveBadge = document.createElement("span");
    liveBadge.className = "pill pill-live";
    liveBadge.textContent = "LIVE GITHUB API";
    badgeRow.append(liveBadge);

    const trackBadge = document.createElement("span");
    trackBadge.className = "pill pill-bounty";
    trackBadge.textContent = "BOUNTY";
    badgeRow.append(trackBadge);

    const evBadge = document.createElement("span");
    evBadge.className = "ev-rate-pill";
    evBadge.textContent = item.evPerHour !== null ? `${item.evPerHourDisplay} est.` : "Unpriced";

    head.append(badgeRow, evBadge);

    const title = document.createElement("h3");
    title.className = "opp-title";
    title.textContent = item.title;

    const sponsor = document.createElement("p");
    sponsor.className = "opp-sponsor";
    sponsor.textContent = `${item.sponsor} · Updated ${item.updatedAt} · ${item.comments} comments`;

    const metrics = document.createElement("div");
    metrics.className = "opp-metrics";
    metrics.append(
      this.metricChip("Reward", item.prizeDisplay),
      this.metricChip("Est. EV", item.expectedValueDisplay),
      this.metricChip("Effort", item.effortLabel),
      this.metricChip("Win Prob", item.winProbabilityPct)
    );

    const deliverables = document.createElement("p");
    deliverables.className = "opp-desc";
    deliverables.textContent = item.deliverables;

    const nodesToAppend = [head, title, sponsor, metrics, deliverables];
    if (Array.isArray(item.signalWarnings) && item.signalWarnings.length > 0) {
      const warn = document.createElement("p");
      warn.className = "live-signal-warn";
      warn.textContent = `Signal caution: ${item.signalWarnings.join(" · ")}`;
      nodesToAppend.push(warn);
    }

    const skillsRow = document.createElement("div");
    skillsRow.className = "skill-row";
    for (const label of (item.labels.length ? item.labels : item.skills)) {
      const tag = document.createElement("span");
      tag.className = "skill-tag";
      tag.textContent = label;
      skillsRow.append(tag);
    }

    const actions = document.createElement("div");
    actions.className = "opp-actions";

    const note = document.createElement("span");
    note.className = "shortlist-meta";
    note.textContent = "External live issue (read-only)";

    const link = document.createElement("a");
    link.className = "btn btn-primary";
    link.href = item.officialUrl;
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
    link.textContent = "Open on GitHub";

    actions.append(note, link);
    nodesToAppend.push(skillsRow, actions);
    card.append(...nodesToAppend);
    return card;
  }

  buildOpportunityCard(item, inShortlist) {
    const card = document.createElement("article");
    card.className = "opp-card";
    card.setAttribute("data-opp-id", item.id);

    const head = document.createElement("div");
    head.className = "opp-head";

    const badgeRow = document.createElement("div");
    badgeRow.className = "badge-row";

    const trackBadge = document.createElement("span");
    trackBadge.className = `pill pill-${item.track}`;
    trackBadge.textContent = item.track.toUpperCase();
    badgeRow.append(trackBadge);

    if (item.zeroFee) {
      const feeBadge = document.createElement("span");
      feeBadge.className = "pill pill-safe";
      feeBadge.textContent = "ZERO FEE";
      badgeRow.append(feeBadge);
    }
    if (item.noKyc) {
      const kycBadge = document.createElement("span");
      kycBadge.className = "pill pill-neutral";
      kycBadge.textContent = "NO KYC";
      badgeRow.append(kycBadge);
    }

    const evBadge = document.createElement("span");
    evBadge.className = "ev-rate-pill";
    evBadge.textContent = `${item.evPerHourDisplay} EV`;

    head.append(badgeRow, evBadge);

    const title = document.createElement("h3");
    title.className = "opp-title";
    title.textContent = item.title;

    const sponsor = document.createElement("p");
    sponsor.className = "opp-sponsor";
    sponsor.textContent = `${item.sponsor} · ${item.settlementRail}`;

    const metrics = document.createElement("div");
    metrics.className = "opp-metrics";
    metrics.append(
      this.metricChip("Top Prize", item.prizeDisplay),
      this.metricChip("Expected Value", `${item.expectedValueDisplay} (${item.winProbabilityPct})`),
      this.metricChip("Effort", `${item.effortHours}h`),
      this.metricChip("Deadline", `${item.deadline} (${item.daysRemaining}d)`)
    );

    const deliverables = document.createElement("p");
    deliverables.className = "opp-desc";
    deliverables.textContent = item.deliverables;

    const skillsRow = document.createElement("div");
    skillsRow.className = "skill-row";
    for (const skill of item.skills) {
      const tag = document.createElement("span");
      tag.className = "skill-tag";
      tag.textContent = skill;
      skillsRow.append(tag);
    }

    const actions = document.createElement("div");
    actions.className = "opp-actions";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = inShortlist ? "btn btn-secondary" : "btn btn-primary";
    addBtn.disabled = inShortlist;
    addBtn.textContent = inShortlist ? "In Shortlist" : "Add to Shortlist";
    addBtn.addEventListener("click", () => {
      this.addToShortlist(item.id, item.effortHours);
    });

    const link = document.createElement("a");
    link.className = "btn-link";
    link.href = item.officialUrl;
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
    link.textContent = "Official Spec / Info";

    actions.append(addBtn, link);
    card.append(head, title, sponsor, metrics, deliverables, skillsRow, actions);
    return card;
  }

  metricChip(label, value) {
    const wrap = document.createElement("div");
    wrap.className = "metric-chip";
    const k = document.createElement("span");
    k.className = "metric-k";
    k.textContent = label;
    const v = document.createElement("strong");
    v.className = "metric-v";
    v.textContent = value;
    wrap.append(k, v);
    return wrap;
  }

  renderShortlist() {
    const snap = this.engine.shortlistSnapshot(this.weeklyHours);
    const verEl = this.el("shortlist-version");
    const countEl = this.el("shortlist-count");
    const hoursEl = this.el("kpi-total-hours");
    const evEl = this.el("kpi-total-ev");
    const rateEl = this.el("kpi-blended-rate");
    const statusEl = this.el("kpi-feasibility");
    const listEl = this.el("shortlist-items");
    const warnEl = this.el("shortlist-warnings");

    if (verEl) verEl.textContent = `v${snap.version}`;
    if (countEl) countEl.textContent = `${snap.count} selected`;
    if (hoursEl) hoursEl.textContent = `${snap.totalAllocatedHours}h`;
    if (evEl) evEl.textContent = snap.totalExpectedValueDisplay;
    if (rateEl) rateEl.textContent = snap.blendedEvPerHourDisplay;
    if (statusEl) {
      statusEl.textContent = snap.count === 0
        ? "Empty"
        : (snap.feasibleAtDefaultWeeklyHours ? "Feasible" : "Overcommitted");
      statusEl.className = snap.count === 0
        ? "kpi-value"
        : (snap.feasibleAtDefaultWeeklyHours ? "kpi-value kpi-ok" : "kpi-value kpi-warn");
    }

    if (warnEl) {
      if (snap.deadlineWarnings.length) {
        warnEl.textContent = snap.deadlineWarnings.join(" ");
        warnEl.hidden = false;
      } else {
        warnEl.textContent = "";
        warnEl.hidden = true;
      }
    }

    if (!listEl) return;
    if (snap.items.length === 0) {
      const p = document.createElement("p");
      p.className = "empty-state";
      p.textContent = "Your shortlist is empty. Click \"Add to Shortlist\" on any opportunity or ask the BountyMesh assistant.";
      listEl.replaceChildren(p);
      return;
    }

    const rows = [];
    for (const item of snap.items) {
      const row = document.createElement("div");
      row.className = "shortlist-row";

      const info = document.createElement("div");
      info.className = "shortlist-info";
      const name = document.createElement("strong");
      name.textContent = item.title;
      const meta = document.createElement("span");
      meta.className = "shortlist-meta";
      meta.textContent = `Due ${item.deadline} · EV ${item.expectedValueDisplay} (${item.evPerHourDisplay})`;
      info.append(name, meta);

      const controls = document.createElement("div");
      controls.className = "shortlist-controls";

      const hrsLabel = document.createElement("span");
      hrsLabel.className = "hours-badge";
      hrsLabel.textContent = `${item.allocatedHours}h`;

      const minusBtn = document.createElement("button");
      minusBtn.type = "button";
      minusBtn.className = "btn-mini";
      minusBtn.setAttribute("aria-label", `Decrease hours for ${item.title}`);
      minusBtn.textContent = "-2h";
      minusBtn.addEventListener("click", () => {
        const next = Math.max(1, item.allocatedHours - 2);
        this.updateShortlist([{ id: item.id, allocatedHours: next }]);
      });

      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "btn-mini";
      plusBtn.setAttribute("aria-label", `Increase hours for ${item.title}`);
      plusBtn.textContent = "+2h";
      plusBtn.addEventListener("click", () => {
        const next = Math.min(200, item.allocatedHours + 2);
        this.updateShortlist([{ id: item.id, allocatedHours: next }]);
      });

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "btn-mini btn-mini-danger";
      rmBtn.setAttribute("aria-label", `Remove ${item.title}`);
      rmBtn.textContent = "Remove";
      rmBtn.addEventListener("click", () => {
        this.updateShortlist([{ id: item.id, allocatedHours: 0 }]);
      });

      controls.append(hrsLabel, minusBtn, plusBtn, rmBtn);
      row.append(info, controls);
      rows.push(row);
    }
    listEl.replaceChildren(...rows);
  }

  renderLatestReceipt() {
    const card = this.el("receipt-card");
    const summaryEl = this.el("receipt-summary");
    const sealEl = this.el("receipt-seal");
    const statusEl = this.el("receipt-status");
    const ecdsaBox = this.el("receipt-ecdsa-meta");
    const thumbEl = this.el("receipt-jwk-thumbprint");
    const sigEl = this.el("receipt-ecdsa-sig");
    const exportBtn = this.el("receipt-export-btn");
    const tamperBtn = this.el("receipt-tamper-btn");
    if (!card || !summaryEl || !sealEl || !statusEl) return;

    const latest = this.engine.latestPlanId ? this.engine.localReceipt(this.engine.latestPlanId) : null;
    if (!latest) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    const signed = this.signedReceipts.get(latest.planId) || null;
    statusEl.textContent = latest.status === "locked"
      ? (signed
        ? `LOCKED · ECDSA P-256 SIGNED & SHA-256 (${latest.verifiedIntegrity ? "INTACT" : "MISMATCH"})`
        : `LOCKED · VERIFIED SHA-256 (${latest.verifiedIntegrity ? "INTACT" : "MISMATCH"})`)
      : `WITHDRAWN (v${latest.version})`;
    summaryEl.textContent = `${latest.planId} · ${latest.builderName} · ${latest.items.length} opportunities · ${latest.totalAllocatedHours}h · EV ${latest.totalExpectedValueDisplay} (${latest.blendedEvPerHourDisplay})`;
    sealEl.textContent = latest.sha256Seal;

    if (ecdsaBox && thumbEl && sigEl) {
      if (signed) {
        ecdsaBox.hidden = false;
        thumbEl.textContent = `${signed.keyThumbprint.slice(0, 24)}… (non-extractable P-256)`;
        sigEl.textContent = `${signed.signature.slice(0, 36)}…`;
      } else {
        ecdsaBox.hidden = true;
      }
    }
    if (exportBtn) exportBtn.disabled = !signed;
    if (tamperBtn) tamperBtn.disabled = !signed;
  }

  renderLookupResult() {
    const box = this.el("lookup-result");
    const textEl = this.el("lookup-result-text");
    const withdrawBtn = this.el("lookup-withdraw-btn");
    if (!box || !textEl || !withdrawBtn) return;

    if (!this.inspectedPlan || !this.inspectedPlan.ok) {
      box.hidden = true;
      return;
    }
    const plan = this.inspectedPlan.plan;
    box.hidden = false;
    textEl.textContent = `${plan.planId} (${plan.status.toUpperCase()}, v${plan.version}) · Builder: ${plan.builderName} · ${plan.items.length} items · ${plan.totalAllocatedHours}h · EV ${plan.totalExpectedValueDisplay} · Seal prefix: ${plan.sealPrefix}…`;
    withdrawBtn.hidden = plan.status !== "locked";
  }
}

export class App {
  static page = new BountyMeshPage();
}