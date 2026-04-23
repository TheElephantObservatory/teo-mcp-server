// search_nodes tool — semantic search over TEO's published knowledge graph.
//
// Two-stage retrieval mirrors the Oracle pipeline:
//   1. Generate dual embeddings (3072-dim + 768-dim) from the user query
//   2. Call match_nodes() pgvector RPC (HNSW pre-filter on 768, re-rank on 3072)
//   3. Enrich results with slug, observer, tags, image_url from a secondary nodes query
//
// Only published, non-test nodes are ever returned (enforced by both RLS and the
// match_nodes() function definition itself).

import { getClient } from "../client.js";
import { embedQuery } from "../embed.js";
import type { SearchNodesInput, NodeResult } from "../types.js";

const MATCH_THRESHOLD = 0.45;

type MatchRow = {
  id: string;
  title: string;
  content_chunk: string;
  description_adept: string | null;
  similarity: number;
};

type EnrichedRow = {
  id: string;
  slug: string | null;
  subtitle: string | null;
  image_url: string | null;
  confidence_score: number | null;
  description_apprentice: string | null;
  description_adept: string | null;
  description_magus: string | null;
  observers: { name: string; slug: string } | null;
};

type TagRow = {
  node_id: string;
  tags: { name: string } | null;
};

export async function searchNodes(input: SearchNodesInput): Promise<NodeResult[]> {
  const supabase = getClient();

  const [embedding, embeddingShort] = await embedQuery(input.query);

  const { data: matchRows, error } = await supabase.rpc("match_nodes", {
    query_embedding: embedding,
    query_embedding_short: embeddingShort,
    match_threshold: MATCH_THRESHOLD,
    match_count: input.limit,
  });

  if (error) throw new Error(`match_nodes failed: ${error.message}`);

  const rows = (matchRows ?? []) as MatchRow[];
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);

  // Fetch enrichment fields in parallel
  const [enrichRes, tagsRes] = await Promise.all([
    supabase
      .from("nodes")
      .select("id, slug, subtitle, image_url, confidence_score, description_apprentice, description_adept, description_magus, observers(name, slug)")
      .in("id", ids)
      .eq("status", "published")
      .is("test_run_id", null),
    supabase
      .from("node_tags")
      .select("node_id, tags(name)")
      .in("node_id", ids),
  ]);

  const enrichMap = new Map<string, EnrichedRow>();
  for (const row of (enrichRes.data ?? []) as unknown as EnrichedRow[]) {
    enrichMap.set(row.id, row);
  }

  const tagMap = new Map<string, string[]>();
  for (const row of (tagsRes.data ?? []) as unknown as TagRow[]) {
    const name = row.tags?.name;
    if (!name) continue;
    const list = tagMap.get(row.node_id) ?? [];
    list.push(name);
    tagMap.set(row.node_id, list);
  }

  // Preserve match_nodes similarity order, merge enrichment data
  return rows.map((match): NodeResult => {
    const enriched = enrichMap.get(match.id);
    const tier = input.tier;
    const description =
      tier === "magus"
        ? (enriched?.description_magus ?? enriched?.description_adept ?? match.description_adept)
        : tier === "adept"
          ? (enriched?.description_adept ?? match.description_adept)
          : (enriched?.description_apprentice ?? match.description_adept);

    return {
      slug: enriched?.slug ?? match.id,
      title: match.title,
      subtitle: enriched?.subtitle ?? null,
      description: description ?? null,
      tags: tagMap.get(match.id) ?? [],
      observer: enriched?.observers ?? null,
      confidence_score: enriched?.confidence_score ?? null,
      image_url: enriched?.image_url ?? null,
      source_url: null,
      similarity: match.similarity,
    };
  });
}
