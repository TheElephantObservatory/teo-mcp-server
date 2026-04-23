// get_observer tool — observer profiles and published node lists.
//
// Two modes:
//   - slug provided: full observer profile with bio, nodes, and top tags
//   - no slug: flat directory of all observers (name + slug only)
//
// Nodes are fetched via observer_id (resolved from slug first), not via a join filter,
// because Supabase doesn't support filtering on embedded FK relations.

import { getClient } from "../client.js";
import type { GetObserverInput, ObserverResult, ObserverRef } from "../types.js";

type ObserverRow = {
  id: string;
  slug: string;
  name: string;
  bio: string | null;
  website_url: string | null;
  image_url: string | null;
};

type NodeRow = {
  id: string;
  title: string;
  slug: string | null;
  node_tags: { tags: { name: string } | null }[];
};

export async function getObserver(
  input: GetObserverInput
): Promise<ObserverResult | ObserverRef[]> {
  const supabase = getClient();

  if (!input.slug) {
    const { data, error } = await supabase
      .from("observers")
      .select("slug, name")
      .order("name");

    if (error) throw new Error(`observers list failed: ${error.message}`);
    return (data ?? []) as ObserverRef[];
  }

  const { data: observer, error: obsError } = await supabase
    .from("observers")
    .select("id, slug, name, bio, website_url, image_url")
    .eq("slug", input.slug)
    .single();

  if (obsError || !observer) return [];

  const obs = observer as ObserverRow;

  // Use observer_id FK directly — Supabase can't filter embedded joins
  const { data: nodes, error: nodesError } = await supabase
    .from("nodes")
    .select("id, title, slug, node_tags(tags(name))")
    .eq("observer_id", obs.id)
    .eq("status", "published")
    .is("test_run_id", null)
    .order("title");

  if (nodesError) throw new Error(`observer nodes failed: ${nodesError.message}`);

  // Compute top tags from this observer's nodes
  const tagCounts = new Map<string, number>();
  const nodeRefs: { slug: string; title: string }[] = [];

  for (const node of (nodes ?? []) as unknown as NodeRow[]) {
    nodeRefs.push({ slug: node.slug ?? node.id, title: node.title });
    for (const nt of node.node_tags ?? []) {
      const name = nt.tags?.name;
      if (name) tagCounts.set(name, (tagCounts.get(name) ?? 0) + 1);
    }
  }

  const top_tags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name]) => name);

  return {
    slug: obs.slug,
    name: obs.name,
    bio: obs.bio,
    website_url: obs.website_url,
    image_url: obs.image_url,
    top_tags,
    nodes: nodeRefs,
  };
}
