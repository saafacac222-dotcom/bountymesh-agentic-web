// Public read-only actions shared with any Open Agentic Website via BountyMesh's action bridge.
// Runs in a hidden iframe on BountyMesh's origin (no live page DOM, no visitor shortlist or private notes).
import { CatalogData } from "../js/catalog-data.js";
import { PortfolioEngine } from "../js/portfolio-engine.js";
import { trustedHtml } from "../runtime/trusted-types.js";

class BridgeActions {
  /**
   * All three shared actions expose strictly public catalog data and deterministic ROI math,
   * never visitor-specific shortlists or private notes, so "*" allows open web federation.
   */
  static EVERY_SITE = ["*"];

  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.searchOpportunitiesAction());
    actions.register(BridgeActions.evaluateRoiAction());
  }

  static readStateAction() {
    return {
      name: "get_bountymesh_state",
      description: "Read today's date, BountyMesh's public catalog of bounties, grants and hackathons, scoring rubric and page facts (partner links and disclaimers). Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readState,
    };
  }

  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    const partnerLinks = [];
    for (const anchor of page.querySelectorAll("a[data-partner-link]")) {
      partnerLinks.push({
        name: anchor.textContent.trim(),
        url: anchor.href,
      });
    }
    return {
      today: CatalogData.todayInfo(),
      catalog: PortfolioEngine.publicCatalog(),
      rubric: CatalogData.SCORING_RUBRIC,
      pageFacts: {
        siteName: "BountyMesh",
        scopeNote: page.querySelector("#page-scope-note")?.textContent.trim() || CatalogData.SCORING_RUBRIC.demoDisclaimer,
        partnerLinks: partnerLinks,
      },
    };
  }

  static searchOpportunitiesAction() {
    return {
      name: "search_opportunities",
      description: "Filter BountyMesh's public catalog by track, skill, maxHours, minPrizeUsd, zeroFeeOnly or noKycOnly, sorted by EV per hour. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          track: {
            type: "string",
            enum: CatalogData.TRACKS.slice(),
            description: "Optional track: hackathon, grant or bounty.",
          },
          skill: {
            type: "string",
            enum: CatalogData.SKILLS.slice(),
            description: "Optional skill tag.",
          },
          maxHours: {
            type: "integer",
            minimum: 1,
            maximum: 200,
            description: "Optional upper limit on effort hours.",
          },
          minPrizeUsd: {
            type: "integer",
            minimum: 0,
            maximum: 1000000,
            description: "Optional minimum prize in USD.",
          },
          zeroFeeOnly: {
            type: "boolean",
            description: "True to require zero entry fee.",
          },
          noKycOnly: {
            type: "boolean",
            description: "True to require no KYC identity check.",
          },
        },
      },
      execute: (args) => new PortfolioEngine().searchOpportunities(args),
    };
  }

  static evaluateRoiAction() {
    return {
      name: "evaluate_roi",
      description: "Compute deterministic expected value, EV per hour, weekly capacity feasibility and deadline collisions for BountyMesh opportunity IDs. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["opportunityIds"],
        properties: {
          opportunityIds: {
            type: "array",
            minItems: 1,
            maxItems: CatalogData.OPPORTUNITIES.length,
            items: {
              type: "string",
              enum: CatalogData.opportunityIds(),
            },
            description: "Unique opportunity IDs from website_get_bountymesh_state.",
          },
          weeklyHours: {
            type: "integer",
            minimum: 1,
            maximum: 80,
            description: "Available hours per week (default 15).",
          },
        },
      },
      execute: (args) => new PortfolioEngine().evaluateRoi(args.opportunityIds, args.weeklyHours),
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
