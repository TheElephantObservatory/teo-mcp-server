// lookup_glossary tool — TEO's Rosetta Stone terminology dictionary.
//
// Three modes:
//   - term provided: case-insensitive substring match on term name
//   - query provided: substring match across both term and definition
//   - neither: return the full glossary sorted alphabetically
//
// The glossary table has no per-node FK — it's a flat corpus-level dictionary.

import { getClient } from "../client.js";
import type { LookupGlossaryInput, GlossaryResult } from "../types.js";

export async function lookupGlossary(input: LookupGlossaryInput): Promise<GlossaryResult[]> {
  const supabase = getClient();

  let query = supabase.from("glossary").select("term, definition").order("term");

  if (input.term) {
    // ilike for case-insensitive partial match on the term name
    query = query.ilike("term", `%${input.term}%`);
  } else if (input.query) {
    // Search across both term and definition
    query = query.or(
      `term.ilike.%${input.query}%,definition.ilike.%${input.query}%`
    );
  }

  const { data, error } = await query;

  if (error) throw new Error(`glossary lookup failed: ${error.message}`);

  return (data ?? []) as GlossaryResult[];
}
