// Registers BountyMesh page operations with the browser agent runtime.
// Loaded via agent-manifest.json -> actions.module.
// Imports js/app.js by the exact URL index.html loads so manual UI and agents share one state.
import { App } from "./js/app.js";
import { CatalogData } from "./js/catalog-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchOpportunitiesAction());
    actions.register(SiteActions.evaluateRoiAction());
    actions.register(SiteActions.addToShortlistAction());
    actions.register(SiteActions.updateShortlistAction());
    actions.register(SiteActions.inspectPlanAction());
    actions.register(SiteActions.lockSubmissionPlanAction());
    actions.register(SiteActions.withdrawSubmissionPlanAction());
  }

  static readStateAction() {
    return {
      name: "get_bountymesh_state",
      description: "Read today's date, the catalog of bounties/grants/hackathons, scoring rubric, page facts (partner links, disclaimers), current shortlist with its version, and the latest plan locked in this tab. Excludes other visitors' plans. Call again in each turn that needs live state.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static searchOpportunitiesAction() {
    return {
      name: "search_opportunities",
      description: "Filter opportunities by track, skill, maxHours, minPrizeUsd, zeroFeeOnly or noKycOnly, sorted by EV per hour. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          track: { type: "string", enum: CatalogData.TRACKS.slice(), description: "Optional track filter: hackathon, grant or bounty." },
          skill: { type: "string", enum: CatalogData.SKILLS.slice(), description: "Optional skill tag filter." },
          maxHours: { type: "integer", minimum: 1, maximum: 200, description: "Optional upper limit on effort hours." },
          minPrizeUsd: { type: "integer", minimum: 0, maximum: 1000000, description: "Optional minimum top prize in USD." },
          zeroFeeOnly: { type: "boolean", description: "True to require zero entry fee." },
          noKycOnly: { type: "boolean", description: "True to require no KYC identity check." },
        },
      },
      execute: (args) => App.page.searchOpportunities(args),
    };
  }

  static evaluateRoiAction() {
    return {
      name: "evaluate_roi",
      description: "Compute deterministic expected value, EV per hour, weekly capacity feasibility and deadline collisions for a list of opportunity IDs. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["opportunityIds"],
        properties: {
          opportunityIds: {
            type: "array",
            minItems: 1,
            maxItems: CatalogData.OPPORTUNITIES.length,
            items: { type: "string", enum: CatalogData.opportunityIds() },
            description: "Unique opportunity IDs from website_get_bountymesh_state.",
          },
          weeklyHours: { type: "integer", minimum: 1, maximum: 80, description: "Available hours per week (default 15)." },
        },
      },
      execute: (args) => App.page.evaluateRoi(args.opportunityIds, args.weeklyHours),
    };
  }

  static addToShortlistAction() {
    return {
      name: "add_to_shortlist",
      description: "Call it only when the visitor asks, with an id from website_get_bountymesh_state. Add one opportunity to the visible shortlist with optional allocatedHours, keeping existing items. Returns updated shortlist and new version. Does not lock a plan.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", enum: CatalogData.opportunityIds(), description: "Opportunity id from website_get_bountymesh_state." },
          allocatedHours: { type: "integer", minimum: 1, maximum: 200, description: "Optional whole hours to budget (defaults to catalog effortHours)." },
        },
      },
      execute: (args) => App.page.addToShortlist(args.id, args.allocatedHours),
    };
  }

  static updateShortlistAction() {
    return {
      name: "update_shortlist",
      description: "Call it only when the visitor asks. Set exact allocatedHours for listed opportunities in the shortlist (0 removes an item). Validates every entry before changing any. Returns updated shortlist and new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["updates"],
        properties: {
          updates: {
            type: "array",
            minItems: 1,
            maxItems: CatalogData.OPPORTUNITIES.length,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "allocatedHours"],
              properties: {
                id: { type: "string", enum: CatalogData.opportunityIds(), description: "Opportunity id." },
                allocatedHours: { type: "integer", minimum: 0, maximum: 200, description: "New allocated hours, or 0 to remove." },
              },
            },
            description: "Shortlist items to update or remove.",
          },
        },
      },
      execute: (args) => App.page.updateShortlist(args.updates),
    };
  }

  static inspectPlanAction() {
    return {
      name: "inspect_plan",
      description: "Look up a locked submission plan by exact planId and builderName. Returns plan details, version and withdrawal rules, or ok false if not found. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["planId", "builderName"],
        properties: {
          planId: { type: "string", minLength: 1, maxLength: 20, description: "Plan ID such as BM-2027." },
          builderName: { type: "string", minLength: 1, maxLength: 60, description: "Exact builder or team name on the plan." },
        },
      },
      execute: (args) => App.page.inspectPlan(args.planId, args.builderName),
    };
  }

  static lockSubmissionPlanAction() {
    return {
      name: "lock_submission_plan",
      description: "Lock the current shortlist into a verifiable SHA-256 submission plan saved in this browser tab. First ask for builderName and weeklyHours. In the turn you call it, first call website_get_bountymesh_state and wait for its result to get the current shortlist version (earlier turn results are not kept). The browser asks the visitor to confirm. Refuses a stale expectedVersion. Stores the full SHA-256 seal in private sly_data.",
      effect: "irreversible",
      slyData: { writes: ["plan_receipt_seal"] },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["builderName", "weeklyHours", "expectedVersion"],
        properties: {
          builderName: { type: "string", minLength: 1, maxLength: 60, description: "Builder or team name given by the visitor." },
          weeklyHours: { type: "integer", minimum: 1, maximum: 80, description: "Weekly available hours given by the visitor." },
          expectedVersion: { type: "integer", minimum: 0, description: "Current shortlist.version from website_get_bountymesh_state in this turn." },
          privateNotes: { type: "string", maxLength: 300, description: "Optional local strategy note kept strictly in browser memory." },
        },
      },
      execute: (args) => App.page.lockSubmissionPlan(args),
    };
  }

  static withdrawSubmissionPlanAction() {
    return {
      name: "withdraw_submission_plan",
      description: "Mark a locked submission plan as withdrawn in this tab (cannot be undone). In the turn you call it, first call website_inspect_plan and wait for its result to read plan.version. The browser asks the visitor to confirm. Refuses a stale expectedVersion.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["planId", "builderName", "expectedVersion"],
        properties: {
          planId: { type: "string", minLength: 1, maxLength: 20, description: "Plan ID to withdraw, such as BM-2027." },
          builderName: { type: "string", minLength: 1, maxLength: 60, description: "Exact builder or team name on the plan." },
          expectedVersion: { type: "integer", minimum: 1, description: "Current plan.version from website_inspect_plan in this turn." },
        },
      },
      execute: (args) => App.page.withdrawSubmissionPlan(args.planId, args.builderName, args.expectedVersion),
    };
  }
}

export const registerActions = SiteActions.registerActions;
