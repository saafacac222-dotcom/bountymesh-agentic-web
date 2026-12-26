# BountyMesh — Open Agentic Bounty & Grant Navigator

- **Live Open Agentic Website (HTTPS)**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/`
- **Network URL (for peer callers)**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh`
- **Source Repository**: `https://github.com/saafacac222-dotcom/bountymesh-agentic-web`

**BountyMesh** is a zero-backend, static **Open Agentic Website** implementing the **Worldwide Agentic Web MVP Profile 0.3** (18 November 2026). It publishes a portable 3-agent Neuro SAN network (`bountymesh.network.json`) that executes directly in the visitor's browser, calculates risk-adjusted Expected Value (`$/hr`) across curated open-source bounties, developer grants, and AI hackathons, enforces optimistic concurrency and visitor confirmation dialogs before locking SHA-256 submission plans, and federates with live Open Agentic Web partner sites after explicit visitor consent.

## Key Capabilities

- **3-Agent Portable Neuro SAN Network (`bountymesh`)**:
  - `bountymesh_concierge` (front agent): filters the catalog, edits the shortlist on explicit visitor request, coordinates specialists, and calls approved partner sites after a Visitor Consent Card.
  - `roi_strategist` (read-only specialist): computes deterministic risk-adjusted Expected Value (`prizeUsd × winProbability / effortHours`), weekly hour capacity, and deadline collisions.
  - `submission_auditor` (least-privilege irreversible gatekeeper): sole agent permitted to invoke `website_lock_submission_plan` and `website_withdraw_submission_plan`, each gated by a custom visitor confirmation modal and optimistic `expectedVersion` check.
- **Zero-Key Live Workbench + Pluggable BYOK Runtime**:
  - Works immediately with **zero API key** via the interactive catalog, **opt-in Live GitHub Bounties CORS feed** (`https://api.github.com/search/issues`, `credentials: "omit"`, never auto-fetched on load, never invents dollar figures for unpriced issues), EV/ROI calculator, 1-click Zero-Key Guided Multi-Agent Preview, live SVG Agent Mesh Graph, sanitized Execution Trace Log, Manifest Self-Audit, and Consent-Gated Cross-Site Peer Inspector.
  - Runs live LLM inference in `#assistant` via the official unmodified reference browser runtime (`runtime/`) with hosted **Mozilla Otari** (`https://api.otari.ai/api/v1`, `alibaba/qwen3.8-flash`), **OpenRouter**, **OpenAI**, **Gemini**, **Anthropic**, or any CORS-enabled OpenAI-compatible router.
- **Web Crypto ECDSA P-256 Signed Receipts + 1-Byte Tamper Detection & `sly_data` Isolation**:
  - Locking a plan generates both a synchronous FIPS 180-4 SHA-256 seal (written to `sly_data.plan_receipt_seal`, stripped from the LLM tool receipt and returned privately via `allow.to_upstream`) and a browser-local **non-extractable Web Crypto ECDSA P-256 (`SHA-256`) signature** with RFC 7638 JWK thumbprint. Visitors can export the signed JSON envelope and run an in-browser **Flip 1 Byte (Tamper Test)** or paste any signed receipt to verify `VALID — ECDSA P-256 VERIFIED` vs `INVALID — TAMPER DETECTED`. Private context is deny-by-default across all partner hops.
- **Peer-Callable Action Bridge (`bridge/bridge-actions.js`)**:
  - Any other Open Agentic Website can call `<origin>/bountymesh` and run 3 public read-only actions (`get_bountymesh_state`, `search_opportunities`, `evaluate_roi`, `callerOrigins: ["*"]`) in a hidden frame on BountyMesh's origin.

## Quick Local Run & Verification

Requires **Node.js 22+** (no `npm install` or build step required):

```powershell
# 1. Serve locally with spec-compliant CORS and sandbox-worker CSP headers
node ..\..\targets\agentic-web\skills\agentify-website\scripts\serve_site.mjs . --port 8080 --open-as 127.0.0.1

# 2. Open http://127.0.0.1:8080/ in your browser

# 3. Run the full automated verification suite (syntax, build --check, 11 Node tests, CORS, check_partner, Stage 1 Chrome conformance)
node verify_spec.mjs
```

### Live-Model `P2 page.model` Verification (Optional, Requires Visitor's Own Key)

CI runs `--scripted-only` because automated runners hold no personal API keys. To confirm `P2 page.model` against a live hosted **Mozilla Otari** model (`alibaba/qwen3.8-flash`) using a low-spending-limit key of your own:

```bash
# macOS / Linux
CONFORMANCE_OTARI_API_KEY="otk_your_low_limit_key" \
  node conformance/check_site.mjs https://saafacac222-dotcom.github.io/bountymesh-agentic-web/
```

```powershell
# Windows PowerShell
$env:CONFORMANCE_OTARI_API_KEY = "otk_your_low_limit_key"
node ..\..\targets\agentic-web\conformance\check_site.mjs https://saafacac222-dotcom.github.io/bountymesh-agentic-web/
Remove-Item Env:CONFORMANCE_OTARI_API_KEY
```

*(Other supported routers use `CONFORMANCE_OPENROUTER_API_KEY`, `CONFORMANCE_OPENAI_API_KEY`, `CONFORMANCE_GEMINI_API_KEY`, etc. The conformance checker sends your key on at most one real model request directly to the router and never passes it into the page.)*

### Trying Live BYOK Chat Locally
1. Expand **⚙ AI model settings** in the **Ask BountyMesh** section.
2. Paste an Otari, OpenRouter, OpenAI, Gemini, or Anthropic API key (or use **Connect with Otari** / **Connect with OpenRouter** on HTTPS or `localhost`).
3. Click **Save and start**. Your messages and the page data read by `website_*` tools are sent only to the LLM provider you choose.
4. When finished testing on loopback (`127.0.0.1` / `localhost`), select **Delete setup** under **Advanced settings (optional)** and close the tab (on loopback hosts, the runtime mirrors profiles to a host cookie across ports; on production HTTPS domains, keys stay strictly in origin-scoped `localStorage`).

## Linked Open Agentic Web Partner Sites

BountyMesh uses `peer_policy.mode: "closed"` and explicitly allows two live HTTPS partner networks:

- **Deadline Desk**: `https://deadline-desk-agent.pages.dev/deadline_desk` (open prize contests & hackathons; shares read-only bridge actions)
- **Bounty Desk**: `https://jdz-green.github.io/bounty-desk/bounty_desk` (machine-payable open agent bounties; shares read-only bridge actions)

Before contacting either partner, the browser runtime displays a **Visitor Consent Card** showing the partner label, host, and the first 140 characters of the request (the assistant is instructed to keep requests under 140 characters and never include names, emails, phone numbers, or private codes; always inspect the card before clicking Allow). Selecting **Always allow** skips the card for that host until the tab is reloaded. Partner networks run locally in your browser on your chosen LLM router and key; partner sites never receive your API key or `sly_data`, and partner calls cost more tokens than the card's request-only estimate.

## Calling BountyMesh from Another Agentic Website

- **Network URL**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh`
- **Resolved Network JSON**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh.network.json`
- **Shared Bridge Actions**: `get_bountymesh_state`, `search_opportunities`, `evaluate_roi` (`effect: "read"`, `availability: "bridge"`, `callerOrigins: ["*"]`). Visitor-local shortlists, private notes, and irreversible plan locks are never exposed over the bridge.
- If a calling site's visitor approves a hop to BountyMesh and BountyMesh subsequently requests one of its own partners (`Deadline Desk` or `Bounty Desk`), the calling site's visitor receives a separate consent card for that partner too.

## Project File Layout

| Path | Role |
|---|---|
| `index.html`, `styles.css`, `favicon.svg` | Static HTML5 UI, light/dark developer workbench, SVG Agent Mesh Graph, and `#assistant` mount |
| `js/catalog-data.js`, `js/portfolio-engine.js`, `js/receipt-crypto.js`, `js/live-feed.js` | Pure deterministic catalog, EV/ROI math, optimistic versioning, synchronous SHA-256 sealing, Web Crypto ECDSA P-256 signing/1-byte tamper verifier, and opt-in CORS GitHub bounties parser |
| `js/app.js`, `js/visualizer.js` | Single-source `App.page` controller + live `TraceBus` SVG graph, zero-key demo, manifest self-audit, and consent-gated Peer Inspector |
| `site-actions.js`, `site.js` | Registers 8 typed `website_*` actions + boots reference runtime with custom irreversible confirmation dialogs |
| `bountymesh.hocon`, `agent-manifest.json`, `links.json` | Canonical Neuro SAN source, MVP 0.3 manifest, and peer link map |
| `bountymesh.network.json`, `agent-mcp.json`, `.well-known/*` | Build-generated resolved portable network & discovery metadata |
| `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `bridge/bridge-actions.js` | Cross-origin iframe Action Bridge sharing 3 public read-only actions |
| `runtime/` | Official `skills/agentify-website/runtime/` copied verbatim unchanged (39 files) |
| `_headers`, `.htaccess` | Static host CORS (`Access-Control-Allow-Origin: *`) & `sandbox-worker.js` CSP rules |
| `tests/agentified.test.mjs`, `verify_spec.mjs` | Automated unit/integration tests and Stage 1 end-to-end conformance runner |

## Static Hosting Headers

Deploy the folder directly to **Cloudflare Pages**, **Netlify**, or **GitHub Pages** over HTTPS:
- `_headers` automatically sends `Access-Control-Allow-Origin: *` on `/agent-manifest.json`, `/bountymesh.network.json`, `/links.json`, `/agent-mcp.json`, `/.well-known/nsdeploy.json`, and `/.well-known/nsdeploy-agent.json`, plus strict CSP on `/runtime/sandbox-worker.js`.
- Do **not** set `X-Frame-Options: DENY` on `/bridge/*`, because partner sites load `/bridge/action-bridge.html` inside a hidden iframe.

## Scope & Known Limits

- Browser-local demo planner: locking a submission plan saves a verifiable SHA-256 receipt in tab memory only; BountyMesh never submits external forms, collects payments, verifies KYC, or transfers funds.
- Static hosting only; uses the official `agentify-website` browser runtime (`runtime/`). Reversible `write` actions (`add_to_shortlist`, `update_shortlist`) execute immediately when requested; irreversible actions (`lock_submission_plan`, `withdraw_submission_plan`) always wait for explicit confirmation in the visitor's browser dialog.
- Published `.network.json` instructions are public by design (MVP Profile 0.3 §1.1); never place secrets in published files.