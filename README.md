# BountyMesh — Open Agentic Bounty & Grant Navigator

**Live Open Agentic Website (HTTPS):** [https://saafacac222-dotcom.github.io/bountymesh-agentic-web/](https://saafacac222-dotcom.github.io/bountymesh-agentic-web/)

**BountyMesh** is a zero-backend, static **Open Agentic Website** implementing the **Worldwide Agentic Web MVP Profile 0.3** (18 November 2026). It publishes a portable 3-agent Neuro SAN network (`bountymesh.network.json`) that executes directly in the visitor's browser, calculates risk-adjusted Expected Value (`$/hr`) across curated open-source bounties, developer grants, and AI hackathons, enforces optimistic concurrency and visitor confirmation dialogs before locking SHA-256 submission plans, and federates with live Open Agentic Web partner sites after explicit visitor consent.

## Key Capabilities

- **3-Agent Portable Neuro SAN Network (`bountymesh`)**:
  - `bountymesh_concierge` (front agent): filters the catalog, edits the shortlist on explicit visitor request, coordinates specialists, and calls approved partner sites after a Visitor Consent Card.
  - `roi_strategist` (read-only specialist): computes deterministic risk-adjusted Expected Value (`prizeUsd × winProbability / effortHours`), weekly hour capacity, and deadline collisions.
  - `submission_auditor` (least-privilege irreversible gatekeeper): sole agent permitted to invoke `website_lock_submission_plan` and `website_withdraw_submission_plan`, each gated by a custom visitor confirmation modal and optimistic `expectedVersion` check.
- **Zero-Key Live Workbench + Pluggable BYOK Runtime**:
  - Works immediately with **zero API key** via the interactive catalog, EV/ROI calculator, 1-click Zero-Key Guided Multi-Agent Preview, live SVG Agent Mesh Graph, sanitized Execution Trace Log, Manifest Self-Audit, and Consent-Gated Cross-Site Peer Inspector.
  - Runs live LLM inference in `#assistant` via the official unmodified reference browser runtime (`runtime/`) synced from `cognizant-ai-labs/agentic-web@3655714f0182f834c561b78ba012a9c604b569c1` (LF SHA-256 prefix `c8851e5d28fc751d`), supporting hosted **Mozilla Otari** (`https://api.otari.ai/api/v1`, `alibaba/qwen3.8-flash`), **OpenRouter**, **OpenAI**, **Gemini**, **Anthropic**, or any CORS-enabled OpenAI-compatible router.
- **Private Context (`sly_data`) Isolation**:
  - Locking a plan writes the full FIPS 180-4 SHA-256 receipt seal to `sly_data.plan_receipt_seal`, stripped from the LLM tool receipt and returned only to the visitor via `allow.to_upstream: { sly_data: ["plan_receipt_seal"] }`. Private context is deny-by-default across all partner hops.
- **Peer-Callable Action Bridge (`bridge/bridge-actions.js`)**:
  - Any other Open Agentic Website can call `<origin>/bountymesh` and run 3 public read-only actions (`get_bountymesh_state`, `search_opportunities`, `evaluate_roi`, `callerOrigins: ["*"]`) in a hidden frame on BountyMesh's origin.

## Linked Open Agentic Web Partner Sites

BountyMesh uses `peer_policy.mode: "closed"` and explicitly allows two live HTTPS partner networks:

- **Deadline Desk**: `https://deadline-desk-agent.pages.dev/deadline_desk` (open prize contests & hackathons; shares read-only bridge actions)
- **Bounty Desk**: `https://jdz-green.github.io/bounty-desk/bounty_desk` (machine-payable open agent bounties; shares read-only bridge actions)

Before contacting either partner, the browser runtime displays a **Visitor Consent Card** showing the partner label, host, and the first 140 characters of the request. Partner networks run locally in your browser on your chosen LLM router and key; partner sites never receive your API key or `sly_data`.

## Calling BountyMesh from Another Agentic Website

- **Network URL**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh`
- **Shared Bridge Actions**: `get_bountymesh_state`, `search_opportunities`, `evaluate_roi` (`effect: "read"`, `availability: "bridge"`, `callerOrigins: ["*"]`). Visitor-local shortlists, private notes, and irreversible plan locks are never exposed over the bridge.

## Scope & Known Limits

- Browser-local demo planner: locking a submission plan saves a verifiable SHA-256 receipt in tab memory only; BountyMesh never submits external forms, collects payments, verifies KYC, or transfers funds.
- Static hosting only; uses the official `agentify-website` browser runtime (`runtime/`). Reversible `write` actions (`add_to_shortlist`, `update_shortlist`) execute immediately when requested; irreversible actions (`lock_submission_plan`, `withdraw_submission_plan`) always wait for explicit confirmation in the visitor's browser dialog.
- Published `.network.json` instructions are public by design (MVP Profile 0.3 §1.1); never place secrets in published files.
