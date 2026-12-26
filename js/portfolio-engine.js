// Pure deterministic portfolio, EV/ROI calculator, optimistic-version shortlist store,
// and synchronous RFC-6234 SHA-256 receipt sealer for BountyMesh.
import { CatalogData } from "./catalog-data.js";

export function sha256Hex(message) {
  const bytes = new TextEncoder().encode(String(message));
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^ ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^ (W[i - 15] >>> 3);
      const s1 = ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^ ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  let hex = "";
  for (let i = 0; i < H.length; i += 1) hex += H[i].toString(16).padStart(8, "0");
  return hex;
}

export class PortfolioEngine {
  constructor() {
    this.version = 0;
    this.shortlist = [{ id: "otari-open-gateway-grant", allocatedHours: 20 }];
    this.plans = new Map();
    this.nextPlanNumber = 1001;
    this.latestPlanId = null;

    for (const seed of CatalogData.SEEDED_PLANS) {
      const canonical = PortfolioEngine.canonicalSealPayload(seed);
      this.plans.set(seed.planId, {
        ...seed,
        items: seed.items.map((item) => ({ ...item })),
        sha256Seal: sha256Hex(canonical),
        seeded: true,
      });
    }
  }

  static parseIsoDay(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  }

  static daysUntil(deadlineIso) {
    const todayIso = CatalogData.todayInfo().iso;
    return Math.round((PortfolioEngine.parseIsoDay(deadlineIso) - PortfolioEngine.parseIsoDay(todayIso)) / 86400000);
  }

  static enrichOpportunity(item) {
    const expectedValueUsd = Math.round(item.prizeUsd * item.winProbability);
    const evPerHour = Number((expectedValueUsd / item.effortHours).toFixed(2));
    const daysRemaining = PortfolioEngine.daysUntil(item.deadline);
    return {
      id: item.id, title: item.title, sponsor: item.sponsor, track: item.track,
      prizeUsd: item.prizeUsd, prizeDisplay: CatalogData.formatUsd(item.prizeUsd),
      poolUsd: item.poolUsd, poolDisplay: CatalogData.formatUsd(item.poolUsd),
      bonusNote: item.bonusNote, effortHours: item.effortHours, deadline: item.deadline,
      daysRemaining, winProbability: item.winProbability,
      winProbabilityPct: `${Math.round(item.winProbability * 100)}%`,
      expectedValueUsd, expectedValueDisplay: CatalogData.formatUsd(expectedValueUsd),
      evPerHour, evPerHourDisplay: CatalogData.formatRate(evPerHour),
      competition: item.competition, skills: item.skills.slice(),
      zeroFee: item.zeroFee, noKyc: item.noKyc, settlementRail: item.settlementRail,
      deliverables: item.deliverables, rules: item.rules, officialUrl: item.officialUrl,
    };
  }

  static publicCatalog() {
    return CatalogData.OPPORTUNITIES.map(PortfolioEngine.enrichOpportunity);
  }

  static canonicalSealPayload(plan) {
    return JSON.stringify({
      schema: "bountymesh.plan-receipt.v1",
      planId: plan.planId, builderName: plan.builderName, lockedOn: plan.lockedOn,
      weeklyHours: plan.weeklyHours, totalAllocatedHours: plan.totalAllocatedHours,
      totalExpectedValueUsd: plan.totalExpectedValueUsd,
      items: plan.items.map((item) => ({ id: item.id, allocatedHours: item.allocatedHours, deadline: item.deadline })),
    });
  }

  searchOpportunities(filters = {}) {
    const track = filters.track ? String(filters.track).trim().toLowerCase() : "";
    const skill = filters.skill ? String(filters.skill).trim().toLowerCase() : "";
    const maxHours = filters.maxHours !== undefined && filters.maxHours !== null && filters.maxHours !== "" ? Number(filters.maxHours) : null;
    const minPrizeUsd = filters.minPrizeUsd !== undefined && filters.minPrizeUsd !== null && filters.minPrizeUsd !== "" ? Number(filters.minPrizeUsd) : null;
    const zeroFeeOnly = Boolean(filters.zeroFeeOnly);
    const noKycOnly = Boolean(filters.noKycOnly);

    if (track && !CatalogData.TRACKS.includes(track)) {
      return { ok: false, field: "track", reason: `Unknown track "${filters.track}". Choose one of: ${CatalogData.TRACKS.join(", ")}.` };
    }
    if (skill && !CatalogData.SKILLS.includes(skill)) {
      return { ok: false, field: "skill", reason: `Unknown skill "${filters.skill}". Choose one of: ${CatalogData.SKILLS.join(", ")}.` };
    }
    if (maxHours !== null && (!Number.isFinite(maxHours) || maxHours < 1 || maxHours > 200)) {
      return { ok: false, field: "maxHours", reason: "Maximum effort hours must be between 1 and 200." };
    }
    if (minPrizeUsd !== null && (!Number.isFinite(minPrizeUsd) || minPrizeUsd < 0 || minPrizeUsd > 1000000)) {
      return { ok: false, field: "minPrizeUsd", reason: "Minimum prize must be between $0 and $1,000,000." };
    }

    const matches = PortfolioEngine.publicCatalog()
      .filter((item) => {
        if (track && item.track !== track) return false;
        if (skill && !item.skills.includes(skill)) return false;
        if (maxHours !== null && item.effortHours > maxHours) return false;
        if (minPrizeUsd !== null && item.prizeUsd < minPrizeUsd) return false;
        if (zeroFeeOnly && !item.zeroFee) return false;
        if (noKycOnly && !item.noKyc) return false;
        return true;
      })
      .sort((a, b) => b.evPerHour - a.evPerHour || a.deadline.localeCompare(b.deadline));

    return {
      ok: true, today: CatalogData.todayInfo(),
      appliedFilters: { track: track || "all", skill: skill || "all", maxHours, minPrizeUsd, zeroFeeOnly, noKycOnly },
      count: matches.length, matches,
    };
  }

  evaluateRoi(opportunityIds, weeklyHours = 15, hourOverrides = null) {
    if (!Array.isArray(opportunityIds) || opportunityIds.length === 0) {
      return { ok: false, field: "opportunityIds", reason: "Provide at least one opportunity id to evaluate." };
    }
    if (opportunityIds.length > CatalogData.OPPORTUNITIES.length) {
      return { ok: false, field: "opportunityIds", reason: `You can evaluate at most ${CatalogData.OPPORTUNITIES.length} opportunities at once.` };
    }
    const weekly = Number(weeklyHours);
    if (!Number.isInteger(weekly) || weekly < 1 || weekly > 80) {
      return { ok: false, field: "weeklyHours", reason: "Weekly available hours must be a whole number between 1 and 80." };
    }

    const seen = new Set();
    const resolved = [];
    for (const rawId of opportunityIds) {
      const id = String(rawId || "").trim();
      if (seen.has(id)) {
        return { ok: false, field: "opportunityIds", reason: `Opportunity "${id}" was listed more than once. List each opportunity once.` };
      }
      const item = CatalogData.byId(id);
      if (!item) {
        return { ok: false, field: "opportunityIds", reason: `Unknown opportunity id "${id}".` };
      }
      seen.add(id);
      const enriched = PortfolioEngine.enrichOpportunity(item);
      const allocatedHours = hourOverrides && hourOverrides.has(id) ? hourOverrides.get(id) : enriched.effortHours;
      const effectiveEvPerHour = Number((enriched.expectedValueUsd / allocatedHours).toFixed(2));
      resolved.push({ ...enriched, allocatedHours, effectiveEvPerHour, effectiveEvPerHourDisplay: CatalogData.formatRate(effectiveEvPerHour) });
    }

    const byDeadline = resolved.slice().sort((a, b) => a.deadline.localeCompare(b.deadline));
    let cumulativeHours = 0;
    const deadlineWarnings = [];
    const deadlineRiskById = new Map();
    for (const entry of byDeadline) {
      cumulativeHours += entry.allocatedHours;
      const capacityByDeadline = Number(((Math.max(0, entry.daysRemaining) / 7) * weekly).toFixed(1));
      let risk = "Comfortable";
      if (entry.daysRemaining <= 0) {
        risk = "Past deadline";
        deadlineWarnings.push(`${entry.title} deadline (${entry.deadline}) has passed.`);
      } else if (cumulativeHours > capacityByDeadline) {
        risk = "Overcommitted";
        deadlineWarnings.push(`By ${entry.deadline} (${entry.title}), cumulative effort is ${cumulativeHours}h vs ${capacityByDeadline}h capacity at ${weekly}h/week.`);
      } else if (cumulativeHours > capacityByDeadline * 0.85) {
        risk = "Tight";
      }
      deadlineRiskById.set(entry.id, { risk, capacityByDeadline, cumulativeHours });
    }

    const breakdown = resolved
      .map((entry) => {
        const cap = deadlineRiskById.get(entry.id);
        return {
          id: entry.id, title: entry.title, track: entry.track, deadline: entry.deadline,
          daysRemaining: entry.daysRemaining, prizeUsd: entry.prizeUsd, prizeDisplay: entry.prizeDisplay,
          winProbabilityPct: entry.winProbabilityPct, allocatedHours: entry.allocatedHours,
          expectedValueUsd: entry.expectedValueUsd, expectedValueDisplay: entry.expectedValueDisplay,
          evPerHour: entry.effectiveEvPerHour, evPerHourDisplay: entry.effectiveEvPerHourDisplay,
          deadlineRisk: cap.risk, capacityByDeadlineHours: cap.capacityByDeadline,
        };
      })
      .sort((a, b) => b.evPerHour - a.evPerHour || a.deadline.localeCompare(b.deadline));

    const totalPrizePoolUsd = breakdown.reduce((sum, item) => sum + item.prizeUsd, 0);
    const totalExpectedValueUsd = breakdown.reduce((sum, item) => sum + item.expectedValueUsd, 0);
    const totalEffortHours = breakdown.reduce((sum, item) => sum + item.allocatedHours, 0);
    const blendedEvPerHour = Number((totalExpectedValueUsd / totalEffortHours).toFixed(2));
    return {
      ok: true, today: CatalogData.todayInfo(), weeklyHours: weekly, count: breakdown.length,
      totalPrizePoolUsd, totalPrizePoolDisplay: CatalogData.formatUsd(totalPrizePoolUsd),
      totalExpectedValueUsd, totalExpectedValueDisplay: CatalogData.formatUsd(totalExpectedValueUsd),
      totalEffortHours, blendedEvPerHour, blendedEvPerHourDisplay: CatalogData.formatRate(blendedEvPerHour),
      weeksRequired: Number((totalEffortHours / weekly).toFixed(2)),
      feasible: deadlineWarnings.length === 0, deadlineWarnings,
      recommendedOrder: breakdown.map((item) => item.id), breakdown,
    };
  }

  shortlistSnapshot(weeklyHours = 15) {
    if (this.shortlist.length === 0) {
      return {
        version: this.version, count: 0, items: [],
        totalAllocatedHours: 0, totalPrizePoolUsd: 0, totalPrizePoolDisplay: "$0",
        totalExpectedValueUsd: 0, totalExpectedValueDisplay: "$0",
        blendedEvPerHour: 0, blendedEvPerHourDisplay: "$0.00/hr",
        feasibleAtDefaultWeeklyHours: true, deadlineWarnings: [],
      };
    }
    const overrides = new Map(this.shortlist.map((entry) => [entry.id, entry.allocatedHours]));
    const evalResult = this.evaluateRoi(this.shortlist.map((entry) => entry.id), weeklyHours, overrides);
    const items = this.shortlist.map((entry) => {
      const opp = CatalogData.byId(entry.id);
      const enriched = PortfolioEngine.enrichOpportunity(opp);
      const evPerHour = Number((enriched.expectedValueUsd / entry.allocatedHours).toFixed(2));
      return {
        id: entry.id, title: opp.title, track: opp.track, deadline: opp.deadline,
        daysRemaining: enriched.daysRemaining, prizeUsd: opp.prizeUsd, prizeDisplay: enriched.prizeDisplay,
        expectedValueUsd: enriched.expectedValueUsd, expectedValueDisplay: enriched.expectedValueDisplay,
        defaultEffortHours: opp.effortHours, allocatedHours: entry.allocatedHours,
        evPerHour, evPerHourDisplay: CatalogData.formatRate(evPerHour),
      };
    });
    return {
      version: this.version, count: items.length, items,
      totalAllocatedHours: evalResult.totalEffortHours,
      totalPrizePoolUsd: evalResult.totalPrizePoolUsd, totalPrizePoolDisplay: evalResult.totalPrizePoolDisplay,
      totalExpectedValueUsd: evalResult.totalExpectedValueUsd, totalExpectedValueDisplay: evalResult.totalExpectedValueDisplay,
      blendedEvPerHour: evalResult.blendedEvPerHour, blendedEvPerHourDisplay: evalResult.blendedEvPerHourDisplay,
      feasibleAtDefaultWeeklyHours: evalResult.feasible, deadlineWarnings: evalResult.deadlineWarnings,
    };
  }

  addToShortlist(id, allocatedHours = null) {
    const opp = CatalogData.byId(id);
    if (!opp) return { ok: false, field: "id", reason: `Unknown opportunity id "${id}".` };
    const hours = allocatedHours === null || allocatedHours === undefined ? opp.effortHours : Number(allocatedHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 200) {
      return { ok: false, field: "allocatedHours", reason: "Allocated hours must be a whole number between 1 and 200." };
    }
    if (this.shortlist.some((item) => item.id === id)) {
      return { ok: false, field: "id", reason: `"${opp.title}" is already in your shortlist. Use update_shortlist to change its hours or remove it.` };
    }
    this.shortlist.push({ id: opp.id, allocatedHours: hours });
    this.version += 1;
    return { ok: true, added: opp.id, version: this.version, shortlist: this.shortlistSnapshot() };
  }

  updateShortlist(updates) {
    if (!Array.isArray(updates) || updates.length === 0) {
      return { ok: false, field: "updates", reason: "Provide at least one shortlist update." };
    }
    const seen = new Set();
    const validated = [];
    for (const line of updates) {
      const id = String(line?.id || "").trim();
      const opp = CatalogData.byId(id);
      if (!opp) return { ok: false, field: "updates", reason: `Unknown opportunity id "${id}". Nothing in your shortlist was changed.` };
      if (seen.has(id)) return { ok: false, field: "updates", reason: `Opportunity "${id}" appeared twice in updates. List each opportunity once.` };
      seen.add(id);
      const hours = Number(line?.allocatedHours);
      if (!Number.isInteger(hours) || hours < 0 || hours > 200) {
        return { ok: false, field: "allocatedHours", reason: `Allocated hours for "${opp.title}" must be a whole number from 0 (remove) to 200.` };
      }
      validated.push({ id, allocatedHours: hours });
    }
    const nextMap = new Map(this.shortlist.map((entry) => [entry.id, entry.allocatedHours]));
    for (const item of validated) {
      if (item.allocatedHours === 0) nextMap.delete(item.id);
      else nextMap.set(item.id, item.allocatedHours);
    }
    this.shortlist = Array.from(nextMap.entries()).map(([id, allocatedHours]) => ({ id, allocatedHours }));
    this.version += 1;
    return { ok: true, version: this.version, shortlist: this.shortlistSnapshot() };
  }

  checkLockPlan(args = {}) {
    if (this.shortlist.length === 0) {
      return { ok: false, field: "shortlist", reason: "Your shortlist is empty. Add at least one opportunity before locking a submission plan." };
    }
    const expectedVersion = Number(args.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion !== this.version) {
      return { ok: false, field: "expectedVersion", reason: `Your shortlist changed since it was last read (expected version ${args.expectedVersion}, current version is ${this.version}). Read the latest shortlist and try again.` };
    }
    const builderName = String(args.builderName || "").trim();
    if (builderName.length < 2) return { ok: false, field: "builderName", reason: "Enter a builder or team name of at least 2 characters." };
    if (builderName.length > 60) return { ok: false, field: "builderName", reason: "Builder or team name must be 60 characters or fewer." };
    const weeklyHours = Number(args.weeklyHours);
    if (!Number.isInteger(weeklyHours) || weeklyHours < 1 || weeklyHours > 80) {
      return { ok: false, field: "weeklyHours", reason: "Weekly available hours must be a whole number between 1 and 80." };
    }
    const privateNotes = String(args.privateNotes || "").trim();
    if (privateNotes.length > 300) return { ok: false, field: "privateNotes", reason: "Private notes must be 300 characters or fewer." };

    const snap = this.shortlistSnapshot(weeklyHours);
    return {
      ok: true,
      preview: {
        builderName, weeklyHours, expectedVersion, privateNotes, items: snap.items,
        itemTitles: snap.items.map((item) => `${item.title} (${item.allocatedHours}h, due ${item.deadline})`),
        totalAllocatedHours: snap.totalAllocatedHours, totalPrizePoolUsd: snap.totalPrizePoolUsd,
        totalPrizePoolDisplay: snap.totalPrizePoolDisplay, totalExpectedValueUsd: snap.totalExpectedValueUsd,
        totalExpectedValueDisplay: snap.totalExpectedValueDisplay, blendedEvPerHour: snap.blendedEvPerHour,
        blendedEvPerHourDisplay: snap.blendedEvPerHourDisplay, feasible: snap.feasibleAtDefaultWeeklyHours,
        deadlineWarnings: snap.deadlineWarnings,
      },
    };
  }

  lockSubmissionPlan(args = {}) {
    const check = this.checkLockPlan(args);
    if (!check.ok) return check;
    const planId = `BM-${this.nextPlanNumber}`;
    this.nextPlanNumber += 1;
    const record = {
      planId, builderName: check.preview.builderName, weeklyHours: check.preview.weeklyHours,
      status: "locked", version: 1, lockedOn: CatalogData.todayInfo().iso,
      items: check.preview.items.map((item) => ({
        id: item.id, title: item.title, allocatedHours: item.allocatedHours,
        deadline: item.deadline, prizeUsd: item.prizeUsd, expectedValueUsd: item.expectedValueUsd,
      })),
      totalAllocatedHours: check.preview.totalAllocatedHours, totalPrizePoolUsd: check.preview.totalPrizePoolUsd,
      totalExpectedValueUsd: check.preview.totalExpectedValueUsd, blendedEvPerHour: check.preview.blendedEvPerHour,
      privateNotes: check.preview.privateNotes, seeded: false,
    };
    record.sha256Seal = sha256Hex(PortfolioEngine.canonicalSealPayload(record));
    this.plans.set(planId, record);
    this.latestPlanId = planId;
    this.version += 1;
    return {
      ok: true, plan: PortfolioEngine.publicPlanView(record), shortlistVersion: this.version,
      note: "Saved in this browser tab only. No external form was submitted and no payment was collected.",
      sly_data: { plan_receipt_seal: `${planId}:${record.sha256Seal}` },
    };
  }

  static publicPlanView(record) {
    return {
      planId: record.planId, builderName: record.builderName, status: record.status,
      version: record.version, lockedOn: record.lockedOn, weeklyHours: record.weeklyHours,
      items: record.items.map((item) => ({
        id: item.id, title: item.title, allocatedHours: item.allocatedHours,
        deadline: item.deadline, prizeUsd: item.prizeUsd, expectedValueUsd: item.expectedValueUsd,
      })),
      totalAllocatedHours: record.totalAllocatedHours, totalPrizePoolUsd: record.totalPrizePoolUsd,
      totalPrizePoolDisplay: CatalogData.formatUsd(record.totalPrizePoolUsd),
      totalExpectedValueUsd: record.totalExpectedValueUsd,
      totalExpectedValueDisplay: CatalogData.formatUsd(record.totalExpectedValueUsd),
      blendedEvPerHour: record.blendedEvPerHour,
      blendedEvPerHourDisplay: CatalogData.formatRate(record.blendedEvPerHour),
      sealPrefix: record.sha256Seal.slice(0, 16),
      hasPrivateNoteSavedLocally: Boolean(record.privateNotes),
    };
  }

  inspectPlan(planId, builderName) {
    const id = String(planId || "").trim().toUpperCase();
    const name = String(builderName || "").trim();
    if (!id) return { ok: false, field: "planId", reason: "Enter a plan ID, such as BM-2027." };
    if (!name) return { ok: false, field: "builderName", reason: "Enter the builder or team name on the plan." };
    const record = this.plans.get(id);
    if (!record || record.builderName.toLowerCase() !== name.toLowerCase()) {
      return { ok: false, field: "planId", reason: `No submission plan matched ID "${id}" for builder "${name}". Check both fields and try again.` };
    }
    return {
      ok: true, plan: PortfolioEngine.publicPlanView(record),
      withdrawalRule: record.status === "locked"
        ? "This plan can be withdrawn in this tab with no penalty. Withdrawal marks it withdrawn and cannot be undone."
        : "This plan has already been withdrawn.",
    };
  }

  checkWithdrawPlan(planId, builderName, expectedVersion) {
    const lookup = this.inspectPlan(planId, builderName);
    if (!lookup.ok) return lookup;
    if (lookup.plan.status !== "locked") return { ok: false, field: "planId", reason: `Plan ${lookup.plan.planId} is already withdrawn.` };
    const ver = Number(expectedVersion);
    if (!Number.isInteger(ver) || ver !== lookup.plan.version) {
      return { ok: false, field: "expectedVersion", reason: `Plan ${lookup.plan.planId} changed since it was last read (expected version ${expectedVersion}, current version is ${lookup.plan.version}). Inspect the plan again first.` };
    }
    return { ok: true, plan: lookup.plan };
  }

  withdrawSubmissionPlan(planId, builderName, expectedVersion) {
    const check = this.checkWithdrawPlan(planId, builderName, expectedVersion);
    if (!check.ok) return check;
    const record = this.plans.get(check.plan.planId);
    record.status = "withdrawn";
    record.version += 1;
    return { ok: true, plan: PortfolioEngine.publicPlanView(record), note: `Plan ${record.planId} has been marked withdrawn in this browser tab.` };
  }

  latestTabPlan() {
    if (!this.latestPlanId) return null;
    const record = this.plans.get(this.latestPlanId);
    return record ? PortfolioEngine.publicPlanView(record) : null;
  }

  localReceipt(planId) {
    const record = this.plans.get(planId);
    if (!record) return null;
    const recomputed = sha256Hex(PortfolioEngine.canonicalSealPayload(record));
    return {
      ...PortfolioEngine.publicPlanView(record),
      sha256Seal: record.sha256Seal,
      verifiedIntegrity: recomputed === record.sha256Seal,
      canonicalPayload: PortfolioEngine.canonicalSealPayload(record),
    };
  }
}
