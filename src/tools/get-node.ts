// get_node tool — full node detail by slug.
//
// Fetches a single published node with observer, tags, and source transcript URL.
// Glossary terms are matched heuristically against the node's content
// (the glossary table has no per-node FK; terms that appear in the content are surfaced).
// Dimension scores come from the JSONB `dimensions` column set by pipeline step 12.

import { getClient } from "../client.js";
import type { GetNodeInput, NodeResult, GlossaryResult, DimensionScores } from "../types.js";

type NodeRow = {
  id: string;
  slug: string | null;
  title: string;
  subtitle: string | null;
  description_apprentice: string | null;
  description_adept: string | null;
  description_magus: string | null;
  image_url: string | null;
  confidence_score: number | null;
  dimensions: Record<string, number> | null;
  transcripts: { url: string | null } | null;
  observers: { name: string; slug: string } | null;
};

type TagRow = { tags: { name: string } | null };

type GlossaryRow = { term: string; definition: string };

export async function getNode(input: GetNodeInput): Promise<NodeResult | null> {
  const supabase = getClient();

  const { data: node, error } = await supabase
    .from("nodes")
    .select(
      "id, slug, title, subtitle, description_apprentice, description_adept, description_magus, " +
        "image_url, confidence_score, dimensions, " +
        "transcripts(url), observers(name, slug)"
    )
    .eq("slug", input.slug)
    .eq("status", "published")
    .is("test_run_id", null)
    .single();

  if (error || !node) return null;

  const row = node as unknown as NodeRow;

  const [tagsRes, glossaryRes] = await Promise.all([
    supabase.from("node_tags").select("tags(name)").eq("node_id", row.id),
    supabase.from("glossary").select("term, definition"),
  ]);

  const tags = ((tagsRes.data ?? []) as unknown as TagRow[])
    .map((t) => t.tags?.name)
    .filter(Boolean) as string[];

  // Surface glossary terms that appear (case-insensitive) in the node's content
  const searchText = [
    row.description_apprentice,
    row.description_adept,
    row.description_magus,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const glossary: GlossaryResult[] = ((glossaryRes.data ?? []) as GlossaryRow[]).filter((g) =>
    searchText.includes(g.term.toLowerCase())
  );

  const dims = row.dimensions as Record<string, number> | null;
  const dimensions: DimensionScores | undefined = dims
    ? {
        epistemic_humility: dims.epistemic_humility ?? null,
        systems_vision: dims.systems_vision ?? null,
        ontological_agility: dims.ontological_agility ?? null,
        memetic_immunity: dims.memetic_immunity ?? null,
        dialectic_synthesis: dims.dialectic_synthesis ?? null,
      }
    : undefined;

  const description =
    input.tier === "magus"
      ? (row.description_magus ?? row.description_adept ?? row.description_apprentice)
      : input.tier === "adept"
        ? (row.description_adept ?? row.description_apprentice)
        : row.description_apprentice;

  const transcript = row.transcripts as { url: string | null } | null;

  return {
    slug: row.slug ?? input.slug,
    title: row.title,
    subtitle: row.subtitle,
    description: description ?? null,
    tags,
    observer: row.observers ?? null,
    confidence_score: row.confidence_score,
    image_url: row.image_url,
    source_url: transcript?.url ?? null,
    glossary,
    dimensions,
  };
}
