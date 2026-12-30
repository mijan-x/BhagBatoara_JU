/** Names and types shared by all four parts. Tell the whole team before changing any. */

export const MAX_HEIRS = 5;
export const MAX_ASSETS = 8;

export const CASE_STATUSES = ["draft", "active", "agreed", "stopped"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const RELATIONS = ["wife", "husband", "son", "daughter", "other"] as const;
export type Relation = (typeof RELATIONS)[number];

export const ASSET_TYPES = [
  "homestead", "plot", "agricultural", "pond", "flat", "shop", "other",
] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const ASSET_SOURCES = ["typed", "ai_draft"] as const;
export type AssetSource = (typeof ASSET_SOURCES)[number];

export const ROUND_STATUSES = ["open", "locked", "voting", "accepted", "objected"] as const;
export type RoundStatus = (typeof ROUND_STATUSES)[number];

export const PROPOSAL_TYPES = ["highest_value", "least_cash"] as const;
export type ProposalType = (typeof PROPOSAL_TYPES)[number];

export const VOTE_DECISIONS = ["accept", "object"] as const;
export type VoteDecision = (typeof VOTE_DECISIONS)[number];

export type HeirId = string;
export type AssetId = string;

export type SolveInput = {
  heirs: { id: HeirId; shareNum: number; shareDen: number }[]; // in position order
  assets: { id: AssetId }[]; // in position order
  values: Record<HeirId, Record<AssetId, number>>; // whole taka
};

export type Division = {
  type: ProposalType;
  allocation: Record<AssetId, HeirId>;
  cash: Record<HeirId, number>; // + receives, - pays, adds up to exactly 0
  totalCash: number; // sum of the positive amounts
};

export type SolveResult = { highestValue: Division; leastCash: Division };
