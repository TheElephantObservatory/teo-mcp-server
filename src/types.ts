// Shared TypeScript types and Zod input schemas for all six TEO MCP tools.
//
// Response types deliberately exclude internal fields (UUIDs, embedding vectors,
// admin metadata, test_run_id, pipeline internals) — callers get clean,
// semantically meaningful data only.

import { z } from "zod";

// ── Description tier ─────────────────────────────────────────────────────────

/** The three depth levels TEO uses for node descriptions. */
export type DescriptionTier = "apprentice" | "adept" | "magus";

export const TierSchema = z
  .enum(["apprentice", "adept", "magus"])
  .default("apprentice")
  .describe(
    "Depth of node description. apprentice = accessible summary, " +
      "adept = analytical, magus = dense/technical."
  );

// ── Shared response shapes ────────────────────────────────────────────────────

/** Minimal node reference used inside lists and graph results. */
export type NodeRef = {
  slug: string;
  title: string;
};

/** Full node response returned by get_node and search_nodes. */
export type NodeResult = {
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  tags: string[];
  observer: { name: string; slug: string } | null;
  confidence_score: number | null;
  image_url: string | null;
  source_url: string | null;
  /** Only present on get_node — glossary terms relevant to this node */
  glossary?: GlossaryResult[];
  /** Only present on get_node — epistemic dimension scores (0-20 each) */
  dimensions?: DimensionScores;
  /** Only present on search_nodes — cosine similarity score (0-1) */
  similarity?: number;
};

/** Epistemic dimension scores assigned by the pipeline (each 0–20). */
export type DimensionScores = {
  epistemic_humility: number | null;
  systems_vision: number | null;
  ontological_agility: number | null;
  memetic_immunity: number | null;
  dialectic_synthesis: number | null;
};

/** A glossary term and its definition. */
export type GlossaryResult = {
  term: string;
  definition: string;
};

/** Observer profile with associated node list. */
export type ObserverResult = {
  slug: string;
  name: string;
  bio: string | null;
  website_url: string | null;
  image_url: string | null;
  top_tags: string[];
  nodes: NodeRef[];
};

/** Minimal observer listing entry. */
export type ObserverRef = {
  slug: string;
  name: string;
};

/** A node with its edge relationship to the center node. */
export type NeighborNode = NodeRef & {
  relationship: "prerequisite" | "relates_to" | "extends" | "contrasts";
  description: string | null;
  tags: string[];
};

/** Graph neighborhood centered on a node. */
export type NeighborhoodResult = {
  center: NodeResult;
  neighbors: NeighborNode[];
};

/** Active weekend constellation. */
export type ConstellationResult = {
  weekend_of: string;
  title: string;
  theme: string | null;
  featured_nodes: NodeRef[];
  featured_observers: ObserverRef[];
};

// ── Tool input schemas ────────────────────────────────────────────────────────

export const SearchNodesInput = z.object({
  query: z.string().min(1).describe("Natural language question or concept to search for."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(20)
    .default(5)
    .describe("Number of results to return (1–20). Default 5."),
  tier: TierSchema,
});
export type SearchNodesInput = z.infer<typeof SearchNodesInput>;

export const GetNodeInput = z.object({
  slug: z.string().min(1).describe("The node's URL slug (e.g. 'relevance-realization')."),
  tier: TierSchema,
});
export type GetNodeInput = z.infer<typeof GetNodeInput>;

export const LookupGlossaryInput = z.object({
  term: z
    .string()
    .optional()
    .describe("Exact or partial term to look up (case-insensitive)."),
  query: z
    .string()
    .optional()
    .describe("Keyword to search across both term names and definitions."),
});
export type LookupGlossaryInput = z.infer<typeof LookupGlossaryInput>;

export const GetObserverInput = z.object({
  slug: z
    .string()
    .optional()
    .describe(
      "Observer's URL slug (e.g. 'john-vervaeke'). Omit to list all observers."
    ),
});
export type GetObserverInput = z.infer<typeof GetObserverInput>;

export const ExploreNeighborhoodInput = z.object({
  slug: z.string().min(1).describe("Slug of the center node to explore."),
  depth: z
    .number()
    .int()
    .min(1)
    .max(2)
    .default(1)
    .describe("Hop depth (1 = direct connections, 2 = connections-of-connections). Default 1."),
});
export type ExploreNeighborhoodInput = z.infer<typeof ExploreNeighborhoodInput>;

export const GetConstellationInput = z.object({
  weekend_of: z
    .string()
    .optional()
    .describe(
      "ISO date string (YYYY-MM-DD) for a specific weekend. Omit to get the current or most recent constellation."
    ),
});
export type GetConstellationInput = z.infer<typeof GetConstellationInput>;
