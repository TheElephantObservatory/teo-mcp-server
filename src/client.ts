// Read-only Supabase client for the TEO MCP server.
//
// Uses the public anon key — RLS on the TEO database restricts all reads to
// published, non-test content, so no service-role key is needed or wanted here.
// This is intentional: external callers should never see draft, processing, or
// test-run nodes regardless of how this client is configured.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

/**
 * Returns the singleton Supabase client, initialising it on first call.
 * Throws if the required env vars are not set.
 */
export function getClient(): SupabaseClient {
  if (_client) return _client;

  const url = process.env.TEO_SUPABASE_URL;
  const key = process.env.TEO_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing required environment variables: TEO_SUPABASE_URL and TEO_SUPABASE_ANON_KEY. " +
        "Set them before starting the MCP server."
    );
  }

  _client = createClient(url, key, {
    auth: {
      // MCP server is a server-side process — disable session persistence.
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return _client;
}
