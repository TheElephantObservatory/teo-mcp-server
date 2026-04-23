#!/usr/bin/env node
// TEO Telescope Protocol — MCP server entry point.
//
// Exposes TEO's knowledge graph as read-only MCP tools for any MCP-compatible
// AI client (Claude Desktop, Cursor, etc.). All tools are anonymous and free;
// no auth required. Rate limiting applied per-process.
//
// Tools registered here:
//   search_nodes         — semantic search over 700+ published nodes
//   get_node             — full node detail by slug
//   lookup_glossary      — sensemaking terminology dictionary
//   get_observer         — observer profiles and node lists
//   explore_neighborhood — graph traversal from a center node
//   get_constellation    — current weekend editorial theme

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import {
  SearchNodesInput,
  GetNodeInput,
  LookupGlossaryInput,
  GetObserverInput,
  ExploreNeighborhoodInput,
  GetConstellationInput,
} from "./types.js";

import { searchNodes } from "./tools/search-nodes.js";
import { getNode } from "./tools/get-node.js";
import { lookupGlossary } from "./tools/lookup-glossary.js";
import { getObserver } from "./tools/get-observer.js";
import { exploreNeighborhood } from "./tools/explore-neighborhood.js";
import { getConstellation } from "./tools/get-constellation.js";
import { generalLimiter, embeddingLimiter, assertRateLimit } from "./rate-limit.js";

const server = new McpServer({
  name: "teo-telescope-protocol",
  version: "0.1.0",
});

// ── search_nodes ──────────────────────────────────────────────────────────────

server.registerTool(
  "search_nodes",
  {
    description:
      "Semantically search TEO's knowledge graph. Returns the most relevant nodes " +
      "for a natural language query — concepts, ideas, thinkers, frameworks. " +
      "Great for: 'what does TEO say about X?', 'find nodes related to Y', 'concepts similar to Z'.",
    inputSchema: SearchNodesInput,
  },
  async (input) => {
    assertRateLimit(embeddingLimiter, "search_nodes");
    const result = await searchNodes(input);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── get_node ─────────────────────────────────────────────────────────────────

server.registerTool(
  "get_node",
  {
    description:
      "Retrieve the full detail of a single TEO node by its slug. " +
      "Returns a description at the requested tier (apprentice/adept/magus), " +
      "tags, observer attribution, confidence score, glossary terms, " +
      "epistemic dimension scores, and source video link.",
    inputSchema: GetNodeInput,
  },
  async (input) => {
    assertRateLimit(generalLimiter, "get_node");
    const result = await getNode(input);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── lookup_glossary ───────────────────────────────────────────────────────────

server.registerTool(
  "lookup_glossary",
  {
    description:
      "Look up sensemaking terminology in TEO's Rosetta Stone glossary. " +
      "Pass a 'term' for a direct lookup, a 'query' to search across definitions, " +
      "or omit both to retrieve the full glossary. " +
      "Covers concepts like symmathesy, relevance realization, Game B, polycentric governance, and more.",
    inputSchema: LookupGlossaryInput,
  },
  async (input) => {
    assertRateLimit(generalLimiter, "lookup_glossary");
    const result = await lookupGlossary(input);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── get_observer ──────────────────────────────────────────────────────────────

server.registerTool(
  "get_observer",
  {
    description:
      "Get the profile and published node list for a TEO observer (intellectual contributor). " +
      "Pass a 'slug' (e.g. 'john-vervaeke') for a full profile, " +
      "or omit it to list all observers with their slugs.",
    inputSchema: GetObserverInput,
  },
  async (input) => {
    assertRateLimit(generalLimiter, "get_observer");
    const result = await getObserver(input);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── explore_neighborhood ──────────────────────────────────────────────────────

server.registerTool(
  "explore_neighborhood",
  {
    description:
      "Explore the knowledge graph neighborhood around a node. " +
      "Returns directly connected nodes (depth=1) or two-hop connections (depth=2) " +
      "along with the relationship type (prerequisite / relates_to / extends / contrasts). " +
      "Useful for discovering conceptual context and related ideas.",
    inputSchema: ExploreNeighborhoodInput,
  },
  async (input) => {
    assertRateLimit(generalLimiter, "explore_neighborhood");
    const result = await exploreNeighborhood(input);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── get_constellation ─────────────────────────────────────────────────────────

server.registerTool(
  "get_constellation",
  {
    description:
      "Get TEO's current (or a specific past) weekend constellation — " +
      "the weekly editorial theme with featured nodes and observers. " +
      "Constellations run Friday–Sunday and anchor the Observatory Hours focus period.",
    inputSchema: GetConstellationInput,
  },
  async (input) => {
    assertRateLimit(generalLimiter, "get_constellation");
    const result = await getConstellation(input);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── Boot ──────────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("TEO MCP server failed to start:", err);
  process.exit(1);
});
