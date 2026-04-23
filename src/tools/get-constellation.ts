// get_constellation tool — current or past weekend editorial theme.
//
// Fetches from observatory_weekends. For external callers, only scheduled/active/published
// constellations are visible — drafts are admin-only.
//
// featured_node_ids is an array of UUIDs; resolves to title+slug pairs.
// featured_observer_slugs is an array of slugs; resolves to name+slug pairs.

import { getClient } from "../client.js";
import type { GetConstellationInput, ConstellationResult } from "../types.js";

type WeekendRow = {
  weekend_of: string;
  title: string;
  theme: string | null;
  featured_node_ids: string[] | null;
  featured_observer_slugs: string[] | null;
};

export async function getConstellation(
  input: GetConstellationInput
): Promise<ConstellationResult | null> {
  const supabase = getClient();

  let query = supabase
    .from("observatory_weekends")
    .select("weekend_of, title, theme, featured_node_ids, featured_observer_slugs")
    .in("status", ["scheduled", "active", "published"]);

  if (input.weekend_of) {
    query = query.eq("weekend_of", input.weekend_of).single() as typeof query;
  } else {
    // Most recent constellation at or before today
    query = query
      .lte("weekend_of", new Date().toISOString().slice(0, 10))
      .order("weekend_of", { ascending: false })
      .limit(1);
  }

  const { data, error } = await query;

  if (error || !data) return null;

  const row = (Array.isArray(data) ? data[0] : data) as WeekendRow | undefined;
  if (!row) return null;

  const nodeIds = row.featured_node_ids ?? [];
  const observerSlugs = row.featured_observer_slugs ?? [];

  // Resolve node IDs to title+slug in parallel with observer slug → name
  const [nodesRes, observersRes] = await Promise.all([
    nodeIds.length > 0
      ? supabase
          .from("nodes")
          .select("id, title, slug")
          .in("id", nodeIds)
          .eq("status", "published")
          .is("test_run_id", null)
      : Promise.resolve({ data: [] }),
    observerSlugs.length > 0
      ? supabase.from("observers").select("slug, name").in("slug", observerSlugs)
      : Promise.resolve({ data: [] }),
  ]);

  const nodeMap = new Map(
    ((nodesRes.data ?? []) as { id: string; title: string; slug: string | null }[]).map(
      (n) => [n.id, { slug: n.slug ?? n.id, title: n.title }]
    )
  );

  // Preserve the authored ordering from featured_node_ids
  const featured_nodes = nodeIds
    .map((id) => nodeMap.get(id))
    .filter(Boolean) as { slug: string; title: string }[];

  const featured_observers = (
    (observersRes.data ?? []) as { slug: string; name: string }[]
  ).map((o) => ({ slug: o.slug, name: o.name }));

  return {
    weekend_of: row.weekend_of,
    title: row.title,
    theme: row.theme ?? null,
    featured_nodes,
    featured_observers,
  };
}
