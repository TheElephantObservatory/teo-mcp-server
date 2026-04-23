// Per-process in-memory rate limiter for the TEO MCP server.
//
// Since this server runs as a stdio process (one instance per MCP client
// session), rate limiting is per-session, not per-IP. This protects against:
//   - Runaway agent loops calling search_nodes in a tight cycle
//   - Accidental Gemini embedding API cost spikes from semantic search
//   - Supabase connection exhaustion from a single over-eager client
//
// Two limiters are pre-built:
//   - general: 100 calls/hour for all read-only DB tools
//   - embedding: 50 calls/hour for search_nodes (incurs a Gemini API cost)

interface BucketEntry {
  count: number;
  windowStart: number;
}

interface RateLimitResult {
  ok: boolean;
  remaining: number;
  /** Unix timestamp (seconds) when the window resets */
  reset: number;
}

function createLimiter(limit: number, windowMs: number) {
  let entry: BucketEntry = { count: 0, windowStart: Date.now() };

  return {
    check(): RateLimitResult {
      const now = Date.now();

      if (now - entry.windowStart >= windowMs) {
        entry = { count: 1, windowStart: now };
        return { ok: true, remaining: limit - 1, reset: Math.ceil((now + windowMs) / 1000) };
      }

      const resetAt = Math.ceil((entry.windowStart + windowMs) / 1000);

      if (entry.count >= limit) {
        return { ok: false, remaining: 0, reset: resetAt };
      }

      entry.count++;
      return { ok: true, remaining: limit - entry.count, reset: resetAt };
    },
  };
}

const HOUR_MS = 60 * 60 * 1000;

/** Rate limiter for all non-embedding tools (100 calls/hour). */
export const generalLimiter = createLimiter(100, HOUR_MS);

/** Rate limiter for search_nodes — incurs Gemini embedding cost (50 calls/hour). */
export const embeddingLimiter = createLimiter(50, HOUR_MS);

/**
 * Check a rate limiter and throw a user-readable error if the limit is hit.
 * Called at the top of each tool handler before any DB or API call.
 */
export function assertRateLimit(
  limiter: ReturnType<typeof createLimiter>,
  toolName: string
): void {
  const result = limiter.check();
  if (!result.ok) {
    const resetDate = new Date(result.reset * 1000).toISOString();
    throw new Error(
      `Rate limit reached for ${toolName}. ` +
        `Resets at ${resetDate}. ` +
        `The TEO MCP server limits calls to protect Supabase and the Gemini API from runaway loops.`
    );
  }
}
