# Official Ecosystem Directory PR Entry — `cognizant-ai-labs/agentic-web`

Submit a Pull Request appending the single Markdown table row below to the end of `docs/agentic_websites.md` in [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md).

## Suggested PR Title
`Add BountyMesh to docs/agentic_websites.md`

## Exact Row to Append to `docs/agentic_websites.md`

```markdown
|https://saafacac222-dotcom.github.io/bountymesh-agentic-web/|BountyMesh|Zero-backend Open Agentic bounty, grant and hackathon EV/ROI navigator (MVP Profile 0.3, 3-agent Neuro SAN network: `bountymesh_concierge`, `roi_strategist`, `submission_auditor`, zero-key deterministic workbench + hosted Mozilla Otari/BYOK): scores risk-adjusted expected value per hour, manages an optimistic-versioned shortlist, gates irreversible plan locks and withdrawals behind explicit browser confirmation modals, seals FIPS 180-4 SHA-256 receipts privately via `sly_data` (`allow.to_upstream`), and federates with Deadline Desk and Bounty Desk after Visitor Consent Cards. Callable by any peer via its action bridge sharing three public read-only actions (`get_bountymesh_state`, `search_opportunities`, `evaluate_roi`, `callerOrigins: ["*"]`). Open source: https://github.com/saafacac222-dotcom/bountymesh-agentic-web| `@saafacac222-dotcom` | [Link](https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh.network.json) |
```

## Suggested PR Description

```markdown
Adds **BountyMesh** (`https://saafacac222-dotcom.github.io/bountymesh-agentic-web/`) to the community list of Open Agentic Websites in `docs/agentic_websites.md`.

### Conformance & Interoperability Summary
- **Spec**: Worldwide Agentic Web MVP Profile 0.3
- **Live URL**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/`
- **Network URL**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh`
- **Resolved Network JSON**: `https://saafacac222-dotcom.github.io/bountymesh-agentic-web/bountymesh.network.json`
- **Source Repository**: `https://github.com/saafacac222-dotcom/bountymesh-agentic-web`
- **Outbound Peers (closed `peer_policy`, explicit consent cards)**:
  - Deadline Desk (`https://deadline-desk-agent.pages.dev/deadline_desk`)
  - Bounty Desk (`https://jdz-green.github.io/bounty-desk/bounty_desk`)
- **Inbound Action Bridge (`callerOrigins: ["*"]`, strictly read-only)**:
  - `get_bountymesh_state`, `search_opportunities`, `evaluate_roi`
- **Verification**: Passes `build_network.mjs --check`, `check_partner.mjs`, 9 Node integration tests, and official Stage 1 `conformance/check_site.mjs` (`Result: PASS`).
```