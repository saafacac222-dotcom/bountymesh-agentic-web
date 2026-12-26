// Browser-only interactive observability, live SVG Agent Mesh Graph, Execution Trace Log,
// Zero-Key Guided Multi-Agent Simulation, Manifest Self-Audit, and Consent-Gated Peer Inspector.
// Never sends any cross-origin request automatically on load (strictly visitor-initiated + consent-gated).
import { App } from "./app.js";
import { CatalogData } from "./catalog-data.js";
import { sha256Hex } from "./portfolio-engine.js";

const NODE_SPECS = {
  visitor: {
    title: "Visitor Browser (Zero-Trust Caller)",
    role: "Owns LLM API key (never sent to peers or site backend), approves every cross-origin hop and irreversible plan lock.",
    tools: ["Local UI Controls", "BYOK / Otari Settings", "Explicit Consent Gate"],
    slyPolicy: "Receives allow.to_upstream plan_receipt_seal only in browser memory.",
  },
  bountymesh_concierge: {
    title: "bountymesh_concierge (Front Agent)",
    role: "Public entry agent for the bountymesh network. Reads catalog/state, edits shortlist on request, delegates ROI math & irreversible actions, and federates with approved peers.",
    tools: [
      "website_get_bountymesh_state",
      "website_search_opportunities",
      "website_evaluate_roi",
      "website_add_to_shortlist",
      "website_update_shortlist",
      "website_inspect_plan",
      "roi_strategist",
      "submission_auditor",
      "deadline_desk (peer)",
      "bounty_desk_bounty_desk (peer)",
    ],
    slyPolicy: "allow.to_upstream: [\"plan_receipt_seal\"]; deny-by-default to all peers.",
  },
  roi_strategist: {
    title: "roi_strategist (Specialist Agent)",
    role: "Read-only portfolio optimization specialist. Ranks risk-adjusted EV ($/hr), audits weekly hour budgets, and detects overlapping deadlines.",
    tools: [
      "website_get_bountymesh_state (read)",
      "website_search_opportunities (read)",
      "website_evaluate_roi (read)",
    ],
    slyPolicy: "No sly_data access; zero write or irreversible capabilities.",
  },
  submission_auditor: {
    title: "submission_auditor (Irreversible Gatekeeper)",
    role: "Sole agent authorized to invoke irreversible actions (lock_submission_plan, withdraw_submission_plan). Enforces optimistic version checks and triggers browser confirmation modals.",
    tools: [
      "website_get_bountymesh_state (read)",
      "website_evaluate_roi (read)",
      "website_inspect_plan (read)",
      "website_lock_submission_plan (irreversible)",
      "website_withdraw_submission_plan (irreversible)",
    ],
    slyPolicy: "Writes plan_receipt_seal into sly_data; stripped from LLM transcript.",
  },
  local_actions: {
    title: "Registered Site Actions (website_*)",
    role: "8 typed JSON-Schema actions wrapping App.page. 3 public read actions are also shared to any Open Agentic Website via bridge/bridge-actions.js.",
    tools: ["4 read · 2 reversible write · 2 irreversible (dialog-gated)"],
    slyPolicy: "lock_submission_plan declares slyData.writes: [\"plan_receipt_seal\"].",
  },
  peer_deadline_desk: {
    title: "Peer: Deadline Desk (deadline-desk-agent.pages.dev)",
    role: "Independent Open Agentic Website on another origin for live prize contests & hackathons. Runs locally in this browser on the visitor's key only after Consent Card approval.",
    tools: ["Shared read-only bridge actions + origin-scoped MCP"],
    slyPolicy: "Receives request text (<140 chars) ONLY. Zero BYOK key, zero sly_data.",
  },
  peer_bounty_desk: {
    title: "Peer: Bounty Desk (jdz-green.github.io)",
    role: "Independent Open Agentic Website on another origin for machine-payable agent bounties. Runs locally in this browser only after Consent Card approval.",
    tools: ["Shared read-only bridge actions (callerOrigins: \"*\")"],
    slyPolicy: "Receives request text (<140 chars) ONLY. Zero BYOK key, zero sly_data.",
  },
};

const PEER_PRESETS = [
  { label: "This Site (Self-Audit)", url: "./" },
  { label: "Deadline Desk", url: "https://deadline-desk-agent.pages.dev/" },
  { label: "Bounty Desk", url: "https://jdz-green.github.io/bounty-desk/" },
  { label: "Agent Customs", url: "https://montbaga.github.io/agent-customs/" },
  { label: "Pinned", url: "https://kaushik-srinivasan.github.io/pinned/" },
];

export class Visualizer {
  static traceEvents = [];
  static pendingPeerUrl = null;
  static simRunning = false;

  static init() {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }
    Visualizer.initThemeToggle();
    Visualizer.initTabs();
    Visualizer.initGraphNodes();
    Visualizer.initSampleChips();
    Visualizer.initGuidedDemo();
    Visualizer.initTraceControls();
    Visualizer.initManifestInspector();
    Visualizer.initPeerInspector();

    // Reflect page state changes in the trace log.
    App.page.onChange((eventName, detail) => {
      let summary = `Event: ${eventName}`;
      if (eventName === "shortlist.updated") {
        summary = `Shortlist updated to v${detail.version} (${detail.shortlist.count} items, EV ${detail.shortlist.totalExpectedValueDisplay})`;
      } else if (eventName === "plan.locked" || eventName === "plan.withdrawn") {
        summary = `Plan ${detail.planId} status: ${detail.status}`;
      } else if (eventName === "feed.live_loaded") {
        summary = `Opt-in live GitHub fetch from ${detail.origin} (${detail.count} open issues, credentials: "omit")`;
      } else if (eventName === "feed.live_fallback") {
        summary = `Live GitHub feed fell back to Curated Snapshot: ${detail.reason}`;
      } else if (eventName === "receipt.signed") {
        summary = `Signed ${detail.planId} with ${detail.algorithm} (JWK ${String(detail.keyThumbprint || "").slice(0, 12)}…)`;
      } else if (eventName === "receipt.exported") {
        summary = `Exported signed ${detail.algorithm} receipt JSON for ${detail.planId}`;
      } else if (eventName === "receipt.verified") {
        summary = `Receipt cryptographic check: ${detail.status}`;
      }
      Visualizer.logEvent({
        source: "page",
        actor: "App.page",
        kind: eventName,
        status: eventName === "receipt.verified" && !detail.valid ? "tampered" : "ok",
        summary,
      });
    });
  }

  static initThemeToggle() {
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const root = document.documentElement;
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      btn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
      btn.textContent = next === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
    });
  }

  static initTabs() {
    const tabButtons = document.querySelectorAll("[data-studio-tab]");
    const panels = document.querySelectorAll("[data-studio-panel]");
    for (const btn of tabButtons) {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-studio-tab");
        for (const b of tabButtons) {
          const active = b.getAttribute("data-studio-tab") === target;
          b.setAttribute("aria-selected", active ? "true" : "false");
          b.className = active ? "tab-btn tab-active" : "tab-btn";
        }
        for (const p of panels) {
          p.hidden = p.getAttribute("data-studio-panel") !== target;
        }
        if (target === "manifest") {
          void Visualizer.loadSelfAudit();
        }
      });
    }
  }

  static initGraphNodes() {
    const nodes = document.querySelectorAll("[data-mesh-node]");
    for (const node of nodes) {
      const selectNode = () => {
        const key = node.getAttribute("data-mesh-node");
        Visualizer.showNodeInspector(key);
      };
      node.addEventListener("click", selectNode);
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectNode();
        }
      });
    }
    Visualizer.showNodeInspector("bountymesh_concierge");
  }

  static showNodeInspector(nodeKey) {
    const spec = NODE_SPECS[nodeKey] || NODE_SPECS.bountymesh_concierge;
    const titleEl = document.getElementById("node-inspector-title");
    const roleEl = document.getElementById("node-inspector-role");
    const toolsEl = document.getElementById("node-inspector-tools");
    const slyEl = document.getElementById("node-inspector-sly");
    if (titleEl) titleEl.textContent = spec.title;
    if (roleEl) roleEl.textContent = spec.role;
    if (toolsEl) toolsEl.textContent = spec.tools.join(" · ");
    if (slyEl) slyEl.textContent = spec.slyPolicy;
  }

  static pulseNode(nodeKey, durationMs = 2400) {
    const el = document.querySelector(`[data-mesh-node="${nodeKey}"]`);
    if (!el) return;
    el.setAttribute("data-active", "true");
    Visualizer.showNodeInspector(nodeKey);
    window.setTimeout(() => {
      el.removeAttribute("data-active");
    }, durationMs);
  }

  /**
   * Subscribe to the official reference runtime's TraceBus so every live BYOK turn animates
   * the interactive SVG Agent Mesh Graph and writes sanitized spans to the Trace Log.
   *
   * :param traceBus: engine.trace instance from runtime/trace.js.
   */
  static attachTraceBus(traceBus) {
    if (!traceBus || typeof traceBus.addEventListener !== "function") return;
    traceBus.addEventListener("event", (event) => {
      const ev = event.detail || {};
      const actor = ev.agent || ev.tool || ev.kind || "runtime";
      if (actor === "bountymesh_concierge" || actor === "roi_strategist" || actor === "submission_auditor") {
        Visualizer.pulseNode(actor, 2800);
      } else if (String(actor).startsWith("website_")) {
        Visualizer.pulseNode("local_actions", 2200);
      } else if (String(actor).includes("deadline_desk")) {
        Visualizer.pulseNode("peer_deadline_desk", 2800);
      } else if (String(actor).includes("bounty_desk")) {
        Visualizer.pulseNode("peer_bounty_desk", 2800);
      }

      if (ev.phase === "start" || ev.phase === "end" || ev.phase === "note") {
        const ms = typeof ev.durationMs === "number" ? ` (${Math.round(ev.durationMs)}ms)` : "";
        Visualizer.logEvent({
          source: "runtime",
          actor: String(actor),
          kind: `${ev.kind || "span"}:${ev.phase}`,
          status: ev.status || "info",
          summary: `${ev.model ? `model=${ev.model} ` : ""}${ev.origin ? `origin=${ev.origin} ` : ""}${ev.error ? `error=${ev.error}` : ""}${ms}`.trim() || "Runtime trace event",
        });
      }
    });
  }

  static initSampleChips() {
    const chips = document.querySelectorAll("[data-sample-query]");
    for (const chip of chips) {
      chip.addEventListener("click", () => {
        const query = chip.getAttribute("data-sample-query");
        const input = document.getElementById("ns-input");
        if (input && query) {
          input.value = query;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
          document.getElementById("assistant")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }
  }

  static initGuidedDemo() {
    const btn = document.getElementById("run-guided-demo");
    const logBox = document.getElementById("guided-demo-output");
    if (!btn || !logBox) return;

    btn.addEventListener("click", async () => {
      if (Visualizer.simRunning) return;
      Visualizer.simRunning = true;
      btn.disabled = true;
      logBox.hidden = false;
      const lines = [];
      const pushLine = (badge, text) => {
        const row = document.createElement("div");
        row.className = "demo-step-line";
        const tag = document.createElement("span");
        tag.className = "demo-step-badge";
        tag.textContent = badge;
        const msg = document.createElement("span");
        msg.textContent = text;
        row.append(tag, msg);
        lines.push(row);
        logBox.replaceChildren(...lines);
      };

      const sleep = (ms) => new Promise((r) => window.setTimeout(r, ms));
      try {
        Visualizer.pulseNode("visitor", 1600);
        pushLine("ZERO-KEY PREVIEW", "Running deterministic multi-agent walkthrough using BountyMesh's real App.page actions (no LLM API key called).");
        await sleep(500);

        Visualizer.pulseNode("bountymesh_concierge", 2200);
        Visualizer.pulseNode("local_actions", 2200);
        const search = App.page.searchOpportunities({ zeroFeeOnly: true, maxHours: 24 });
        const top3 = search.matches.slice(0, 3);
        Visualizer.logEvent({
          source: "preview",
          actor: "bountymesh_concierge -> website_search_opportunities",
          kind: "action.read",
          status: "ok",
          summary: `Found ${search.count} zero-fee opportunities <=24h. Top EV/hr: ${top3[0].title} (${top3[0].evPerHourDisplay}).`,
        });
        pushLine("1. CONCIERGE", `Called website_search_opportunities(zeroFeeOnly=true, maxHours=24) -> ${search.count} matches. Top EV/hr: ${top3[0].title} (${top3[0].evPerHourDisplay}).`);
        await sleep(650);

        Visualizer.pulseNode("roi_strategist", 2400);
        const pickIds = ["oaw-challenge-2027", "webmcp-bridge-bounty", "consent-ux-a11y-microgrant"];
        const roi = App.page.evaluateRoi(pickIds, 18);
        Visualizer.logEvent({
          source: "preview",
          actor: "roi_strategist -> website_evaluate_roi",
          kind: "action.read",
          status: "ok",
          summary: `3-item portfolio: ${roi.totalEffortHours}h, EV ${roi.totalExpectedValueDisplay} (${roi.blendedEvPerHourDisplay}), feasible=${roi.feasible}.`,
        });
        pushLine("2. ROI STRATEGIST", `Called website_evaluate_roi(3 items, 18h/wk) -> Total EV ${roi.totalExpectedValueDisplay}, blended ${roi.blendedEvPerHourDisplay}, total ${roi.totalEffortHours}h (${roi.feasible ? "Feasible" : "Tight deadline"}).`);
        await sleep(650);

        Visualizer.pulseNode("bountymesh_concierge", 2000);
        Visualizer.pulseNode("local_actions", 2000);
        let addedCount = 0;
        for (const id of ["oaw-challenge-2027", "webmcp-bridge-bounty"]) {
          const added = App.page.addToShortlist(id);
          if (added.ok) addedCount += 1;
        }
        const snap = App.page.getState().shortlist;
        pushLine("3. SHORTLIST WRITE", `Updated visible shortlist via website_add_to_shortlist (${addedCount} added, now ${snap.count} items at v${snap.version}, EV ${snap.totalExpectedValueDisplay}).`);
        await sleep(650);

        Visualizer.pulseNode("peer_deadline_desk", 2200);
        Visualizer.logEvent({
          source: "preview",
          actor: "bountymesh_concierge -> consent_gate",
          kind: "peer.consent_preview",
          status: "gated",
          summary: "Cross-origin hop to https://deadline-desk-agent.pages.dev paused behind Visitor Consent Card (credentials omitted, sly_data blocked).",
        });
        pushLine("4. CONSENT GATE", "Federation to Deadline Desk (deadline-desk-agent.pages.dev) is gated by Visitor Consent Card (<140-char request, zero BYOK key, zero sly_data). Open the Peer Inspector tab to test live cross-origin inspection.");
        await sleep(650);

        Visualizer.pulseNode("submission_auditor", 2400);
        const preview = App.page.checkLockPlan({
          builderName: "Demo Builder",
          weeklyHours: 18,
          expectedVersion: snap.version,
        });
        const sealHint = preview.ok
          ? sha256Hex(JSON.stringify({ builder: "Demo Builder", version: snap.version, ev: snap.totalExpectedValueUsd })).slice(0, 16)
          : "n/a";
        pushLine("5. AUDITOR GATE", `submission_auditor verified shortlist v${snap.version} (seal preview ${sealHint}…). Irreversible locking NEVER auto-executes — use the Lock Plan form or connect an Otari/OpenRouter key below to trigger the live confirmation dialog!`);
      } finally {
        Visualizer.simRunning = false;
        btn.disabled = false;
      }
    });
  }

  static logEvent(entry) {
    const item = {
      seq: Visualizer.traceEvents.length + 1,
      time: new Date().toISOString().slice(11, 19),
      source: entry.source || "page",
      actor: entry.actor || "system",
      kind: entry.kind || "event",
      status: entry.status || "ok",
      summary: entry.summary || "",
    };
    Visualizer.traceEvents.unshift(item);
    if (Visualizer.traceEvents.length > 80) {
      Visualizer.traceEvents.length = 80;
    }
    Visualizer.renderTraceTable();
  }

  static renderTraceTable() {
    const tbody = document.getElementById("trace-log-body");
    const countEl = document.getElementById("trace-count");
    if (countEl) {
      countEl.textContent = `${Visualizer.traceEvents.length} events`;
    }
    if (!tbody) return;
    if (Visualizer.traceEvents.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.setAttribute("colspan", "5");
      td.className = "empty-state";
      td.textContent = "No trace events yet. Interact with the catalog, run the Zero-Key Demo, inspect a peer, or chat with the assistant.";
      tr.append(td);
      tbody.replaceChildren(tr);
      return;
    }
    const rows = [];
    for (const ev of Visualizer.traceEvents) {
      const tr = document.createElement("tr");
      for (const val of [ev.time, ev.actor, ev.kind, ev.status, ev.summary]) {
        const td = document.createElement("td");
        td.textContent = String(val);
        tr.append(td);
      }
      rows.push(tr);
    }
    tbody.replaceChildren(...rows);
  }

  static initTraceControls() {
    const clearBtn = document.getElementById("trace-clear-btn");
    const exportBtn = document.getElementById("trace-export-btn");
    const exportPre = document.getElementById("trace-export-preview");

    clearBtn?.addEventListener("click", () => {
      Visualizer.traceEvents = [];
      Visualizer.renderTraceTable();
      if (exportPre) exportPre.hidden = true;
    });
    exportBtn?.addEventListener("click", () => {
      const payload = JSON.stringify({
        schema: "bountymesh.trace.v1",
        exportedAt: new Date().toISOString(),
        note: "Sanitized browser trace. No BYOK keys or private sly_data values are included.",
        events: Visualizer.traceEvents.slice().reverse(),
      }, null, 2);
      if (exportPre) {
        exportPre.textContent = payload;
        exportPre.hidden = false;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(payload).catch(() => {});
      }
    });
    Visualizer.renderTraceTable();
  }

  static initManifestInspector() {
    const refreshBtn = document.getElementById("manifest-refresh-btn");
    refreshBtn?.addEventListener("click", () => {
      void Visualizer.loadSelfAudit();
    });
  }

  static async loadSelfAudit() {
    const checksEl = document.getElementById("self-audit-checks");
    const jsonEl = document.getElementById("self-audit-json");
    const hashEl = document.getElementById("self-audit-hash");
    if (!checksEl || !jsonEl) return;

    try {
      const [mRes, nRes, lRes, bRes] = await Promise.all([
        fetch("./agent-manifest.json", { credentials: "omit" }),
        fetch("./bountymesh.network.json", { credentials: "omit" }),
        fetch("./links.json", { credentials: "omit" }),
        fetch("./bridge/agent-manifest.json", { credentials: "omit" }),
      ]);
      const [mText, nText, lText, bText] = await Promise.all([
        mRes.text(),
        nRes.text(),
        lRes.text(),
        bRes.text(),
      ]);
      const manifest = JSON.parse(mText);
      const network = JSON.parse(nText);
      const bridge = JSON.parse(bText);
      const combinedHash = sha256Hex(`${mText}\n${nText}`);

      if (hashEl) {
        hashEl.textContent = `Artifact SHA-256: ${combinedHash}`;
      }

      const agents = (network.tools || []).filter((t) => !t.toolbox && !t.class);
      const toolbox = (network.tools || []).filter((t) => Boolean(t.toolbox));
      const checks = [
        ["Manifest JSON & network entry", Boolean(manifest.networks?.[0]?.name === "bountymesh")],
        ["Front agent exists in network", agents.some((a) => a.name === manifest.networks?.[0]?.front_man)],
        ["Multi-agent portable graph (>=2 agents)", agents.length >= 2],
        ["Closed peer_policy with explicit allowed_peers", manifest.peer_policy?.mode === "closed" && Array.isArray(manifest.allowed_peers)],
        ["Pluggable BYOK router configured (hosted Otari)", Boolean(manifest.llm_router?.base_url && manifest.llm_router?.mock === false)],
        ["Grounded website_* toolbox actions declared", toolbox.length === (manifest.actions?.agentTools?.length || 0)],
        ["Cross-origin Action Bridge published", Boolean(bridge.actions?.module)],
        ["links.json v1 present", JSON.parse(lText).version === 1],
      ];

      const items = [];
      for (const [label, pass] of checks) {
        const li = document.createElement("li");
        li.className = pass ? "audit-pass" : "audit-fail";
        li.textContent = `${pass ? "PASS" : "FAIL"} — ${label}`;
        items.push(li);
      }
      checksEl.replaceChildren(...items);
      jsonEl.textContent = JSON.stringify({ manifest, networkSummary: { agents: agents.map((a) => a.name), toolboxCount: toolbox.length, linkLabels: network.link_labels }, bridge }, null, 2);
    } catch (err) {
      jsonEl.textContent = `Could not inspect local artifacts: ${err.message}`;
    }
  }

  static initPeerInspector() {
    const presetContainer = document.getElementById("peer-presets");
    const urlInput = document.getElementById("peer-url-input");
    const requestBtn = document.getElementById("peer-request-btn");
    const consentBox = document.getElementById("peer-consent-gate");
    const consentSummary = document.getElementById("peer-consent-summary");
    const approveBtn = document.getElementById("peer-consent-approve");
    const declineBtn = document.getElementById("peer-consent-decline");
    const resultEl = document.getElementById("peer-inspect-result");

    if (presetContainer && urlInput) {
      const buttons = [];
      for (const preset of PEER_PRESETS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip-btn";
        btn.textContent = preset.label;
        btn.addEventListener("click", () => {
          urlInput.value = preset.url;
        });
        buttons.push(btn);
      }
      presetContainer.replaceChildren(...buttons);
    }

    requestBtn?.addEventListener("click", () => {
      const raw = (urlInput ? urlInput.value : "").trim();
      if (!raw) return;
      let resolved;
      try {
        resolved = new URL(raw, window.location.href);
      } catch (_err) {
        if (resultEl) {
          resultEl.hidden = false;
          resultEl.textContent = "Invalid URL. Enter a valid https:// Open Agentic Website URL (or ./ for self-audit).";
        }
        return;
      }
      if (!["http:", "https:"].includes(resolved.protocol)) {
        if (resultEl) {
          resultEl.hidden = false;
          resultEl.textContent = "Only http:// or https:// URLs can be inspected.";
        }
        return;
      }
      const base = resolved.href.endsWith("/") ? resolved.href : `${resolved.href}/`;
      Visualizer.pendingPeerUrl = base;
      if (consentSummary) {
        consentSummary.textContent = `Destination origin: ${resolved.origin} · Public GET only (agent-manifest.json, .network.json, bridge/agent-manifest.json) · credentials: "omit" · Zero BYOK keys or sly_data transmitted.`;
      }
      if (consentBox) {
        consentBox.hidden = false;
        consentBox.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      }
      if (declineBtn) {
        declineBtn.focus();
      }
      Visualizer.logEvent({
        source: "peer-inspector",
        actor: "Consent Gate",
        kind: "consent.requested",
        status: "waiting",
        summary: `Awaiting visitor approval before fetching public artifacts from ${resolved.origin}.`,
      });
    });

    declineBtn?.addEventListener("click", () => {
      const declined = Visualizer.pendingPeerUrl;
      Visualizer.pendingPeerUrl = null;
      if (consentBox) consentBox.hidden = true;
      if (resultEl) {
        resultEl.hidden = false;
        resultEl.textContent = "Cross-origin inspection declined by visitor. Zero network requests were sent.";
      }
      Visualizer.logEvent({
        source: "peer-inspector",
        actor: "Consent Gate",
        kind: "consent.declined",
        status: "cancelled",
        summary: `Visitor declined contact with ${declined || "peer"}. Zero bytes sent.`,
      });
    });

    approveBtn?.addEventListener("click", async () => {
      const base = Visualizer.pendingPeerUrl;
      Visualizer.pendingPeerUrl = null;
      if (consentBox) consentBox.hidden = true;
      if (!base || !resultEl) return;

      resultEl.hidden = false;
      resultEl.textContent = `Fetching public Open Agentic Web artifacts from ${base}…`;
      const origin = new URL(base).origin;
      try {
        const manifestUrl = new URL("agent-manifest.json", base).href;
        const mRes = await fetch(manifestUrl, { credentials: "omit", mode: "cors" });
        if (!mRes.ok) {
          throw new Error(`agent-manifest.json answered HTTP ${mRes.status}`);
        }
        const mText = await mRes.text();
        const manifest = JSON.parse(mText);
        const primary = manifest.networks?.[0];
        if (!primary || !primary.hocon) {
          throw new Error("Manifest is missing networks[0].hocon");
        }
        const netUrl = new URL(primary.hocon, base).href;
        const nRes = await fetch(netUrl, { credentials: "omit", mode: "cors" });
        if (!nRes.ok) {
          throw new Error(`Network file answered HTTP ${nRes.status}`);
        }
        const nText = await nRes.text();
        const network = JSON.parse(nText);
        const agents = (network.tools || []).filter((t) => !t.toolbox && !t.class);
        const fingerprint = sha256Hex(`${mText}\n${nText}`);

        const report = {
          inspectedBase: base,
          origin: origin,
          corsFetchSucceeded: true,
          brand: manifest.brand || "(unnamed)",
          networkName: primary.name,
          frontAgent: primary.front_man,
          agentCount: agents.length,
          agentNames: agents.map((a) => a.name),
          peerPolicyMode: manifest.peer_policy?.mode || "(unspecified)",
          allowedPeers: manifest.allowed_peers || [],
          defaultRouter: manifest.llm_router?.base_url || "(unspecified)",
          declaredAgentTools: manifest.actions?.agentTools || [],
          actionBridgeDeclared: Boolean(manifest.actions?.bridge),
          artifactSha256: fingerprint,
          privacyGuarantee: "Fetched with credentials:'omit'; zero visitor keys or sly_data sent.",
        };
        resultEl.textContent = JSON.stringify(report, null, 2);
        Visualizer.logEvent({
          source: "peer-inspector",
          actor: origin,
          kind: "peer.inspected",
          status: "ok",
          summary: `Verified ${primary.name} (${agents.length} agents, SHA-256 ${fingerprint.slice(0, 12)}…).`,
        });
      } catch (err) {
        resultEl.textContent = `Inspection failed closed for ${base}: ${err.message}\n(If cross-origin, the target host must send Access-Control-Allow-Origin: * on agent-manifest.json and its .network.json file.)`;
        Visualizer.logEvent({
          source: "peer-inspector",
          actor: origin,
          kind: "peer.failed",
          status: "error",
          summary: err.message,
        });
      }
    });
  }
}

if (typeof window !== "undefined") {
  Visualizer.init();
}