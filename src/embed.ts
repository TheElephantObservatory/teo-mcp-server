// Gemini embedding helper for the MCP server semantic search.
//
// The TEO corpus uses two embedding dimensions:
//   - 3072-dim for precise cosine re-ranking in match_nodes()
//   - 768-dim for the HNSW pre-filter funnel
// Both are generated in parallel from the same model call to keep latency low.
// Model: gemini-embedding-2-preview (MRL-trained, supports outputDimensionality).

import { GoogleGenerativeAI } from "@google/generative-ai";

const MODEL = "gemini-embedding-2-preview";

let _genAI: GoogleGenerativeAI | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (_genAI) return _genAI;
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  _genAI = new GoogleGenerativeAI(key);
  return _genAI;
}

/**
 * Generates the two embedding vectors needed for match_nodes().
 * Returns [full3072, short768] or throws on API failure.
 */
export async function embedQuery(text: string): Promise<[number[], number[]]> {
  const model = getGenAI().getGenerativeModel({ model: MODEL });

  const [fullRes, shortRes] = await Promise.all([
    model.embedContent({
      content: { role: "user", parts: [{ text }] },
      outputDimensionality: 3072,
    } as Parameters<typeof model.embedContent>[0]),
    model.embedContent({
      content: { role: "user", parts: [{ text }] },
      outputDimensionality: 768,
    } as Parameters<typeof model.embedContent>[0]),
  ]);

  return [fullRes.embedding.values, shortRes.embedding.values];
}
