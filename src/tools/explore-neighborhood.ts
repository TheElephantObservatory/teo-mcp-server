// explore_neighborhood tool — knowledge graph traversal from a center node.
//
// Fetches edges (both directions) from the edges table, then resolves neighbor
// node details. For depth=2, repeats the process for the 1-hop neighbors,
// deduplicating nodes seen at depth=1.
//
// Edge relationships: prerequisite | relates_to | extends | contrasts

import { getClient } from "../client.js";
import type { ExploreNeighborhoodInput, NeighborhoodResult, NeighborNode } from "../types.js";
import { getNode } from "./get-node.js";

type EdgeRow = {
  source_node_id: string;
  target_node_id: string;
  relationship_type: string;
};

type NeighborNodeRow = {
  id: string;
  slug: string | null;
  title: string;
  description_apprentice: string | null;
  node_tags: { tags: { name: string } | null }[];
};

const VALID_RELATIONSHIPS = new Set(["prerequisite", "relates_to", "extends", "contrasts"]);

function safeRelationship(r: string): NeighborNode["relationship"] {
  return VALID_RELATIONSHIPS.has(r) ? (r as NeighborNode["relationship"]) : "relates_to";
}

async function fetchNeighborIds(
  nodeId: string
): Promise<{ neighborId: string; relationship: string }[]> {
  const supabase = getClient();

  const [outRes, inRes] = await Promise.all([
    supabase
      .from("edges")
      .select("source_node_id, target_node_id, relationship_type")
      .eq("source_node_id", nodeId),
    supabase
      .from("edges")
      .select("source_node_id, target_node_id, relationship_type")
      .eq("target_node_id", nodeId),
  ]);

  const edges = [
    ...((outRes.data ?? []) as EdgeRow[]),
    ...((inRes.data ?? []) as EdgeRow[]),
  ];

  return edges.map((e) => ({
    neighborId: e.source_node_id === nodeId ? e.target_node_id : e.source_node_id,
    relationship: e.relationship_type,
  }));
}

async function fetchNeighborNodes(ids: string[]): Promise<NeighborNodeRow[]> {
  if (ids.length === 0) return [];
  const supabase = getClient();

  const { data } = await supabase
    .from("nodes")
    .select("id, slug, title, description_apprentice, node_tags(tags(name))")
    .in("id", ids)
    .eq("status", "published")
    .is("test_run_id", null);

  return (data ?? []) as unknown as NeighborNodeRow[];
}

export async function exploreNeighborhood(
  input: ExploreNeighborhoodInput
): Promise<NeighborhoodResult> {
  const supabase = getClient();

  // Resolve slug → id
  const { data: centerData } = await supabase
    .from("nodes")
    .select("id")
    .eq("slug", input.slug)
    .eq("status", "published")
    .is("test_run_id", null)
    .single();

  if (!centerData) throw new Error(`Node not found: ${input.slug}`);

  const centerId = (centerData as { id: string }).id;

  // Fetch center node as full result (apprentice tier for overview)
  const center = await getNode({ slug: input.slug, tier: "apprentice" });
  if (!center) throw new Error(`Node not found: ${input.slug}`);

  // 1-hop neighbors
  const hop1Edges = await fetchNeighborIds(centerId);
  const hop1Ids = [...new Set(hop1Edges.map((e) => e.neighborId))];
  const hop1Nodes = await fetchNeighborNodes(hop1Ids);

  const nodeMap = new Map(hop1Nodes.map((n) => [n.id, n]));
  const seen = new Set([centerId, ...hop1Ids]);

  const neighbors: NeighborNode[] = [];

  for (const { neighborId, relationship } of hop1Edges) {
    const node = nodeMap.get(neighborId);
    if (!node) continue;

    const tags = (node.node_tags ?? [])
      .map((nt) => nt.tags?.name)
      .filter(Boolean) as string[];

    neighbors.push({
      slug: node.slug ?? node.id,
      title: node.title,
      relationship: safeRelationship(relationship),
      description: node.description_apprentice,
      tags,
    });
  }

  // 2-hop expansion (if requested)
  if (input.depth === 2) {
    for (const hop1Id of hop1Ids) {
      const hop2Edges = await fetchNeighborIds(hop1Id);

      const newIds = hop2Edges
        .map((e) => e.neighborId)
        .filter((id) => !seen.has(id));

      if (newIds.length === 0) continue;

      const hop2Nodes = await fetchNeighborNodes([...new Set(newIds)]);
      const hop2Map = new Map(hop2Nodes.map((n) => [n.id, n]));

      for (const { neighborId, relationship } of hop2Edges) {
        if (seen.has(neighborId)) continue;
        seen.add(neighborId);

        const node = hop2Map.get(neighborId);
        if (!node) continue;

        const tags = (node.node_tags ?? [])
          .map((nt) => nt.tags?.name)
          .filter(Boolean) as string[];

        neighbors.push({
          slug: node.slug ?? node.id,
          title: node.title,
          relationship: safeRelationship(relationship),
          description: node.description_apprentice,
          tags,
        });
      }
    }
  }

  return { center, neighbors };
}
