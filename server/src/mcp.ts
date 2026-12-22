import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import type { Config } from './config.ts';

declare const __PICKER_HTML__: string;

const PICKER_URI = 'ui://gif-picker/picker.html';
const MAX_QUERY_LENGTH = 50; // GIPHY answers longer searches with a 414

const CSP = {
  connectDomains: ['https://api.giphy.com'],
  resourceDomains: [
    'https://media.giphy.com',
    ...[0, 1, 2, 3, 4].map((n) => `https://media${n}.giphy.com`),
    'https://assets.claude.ai', // host fonts
  ],
};

function pickerHtml({ giphyApiKey, rating }: Config): string {
  const json = JSON.stringify({ apiKey: giphyApiKey, rating }).replaceAll('<', '\\u003c');
  return __PICKER_HTML__.replace('"CONFIG"', () => json);
}

export function buildMcpServer(config: Config): McpServer {
  const server = new McpServer({ name: 'gif-picker', version: '0.1.0' });

  registerAppTool(
    server,
    'pick_gif',
    {
      title: 'Pick a GIF',
      description:
        'Show the user a grid of GIPHY results to pick from. Use when the user types /gif or asks to pick a GIF. ' +
        'The result does not include the choice: it arrives as the next user message, starting with "Sending a GIF:".',
      inputSchema: {
        query: z.string().trim().min(1).max(MAX_QUERY_LENGTH).describe("Search words, as the user wrote them"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
      _meta: { ui: { resourceUri: PICKER_URI } },
    },
    async ({ query }) => ({
      content: [
        {
          type: 'text',
          text: `The GIF picker is open for "${query}". The user has not chosen yet. Reply with exactly "…" and nothing else.`,
        },
      ],
      // The transcript keeps this ID, so a reloaded picker can find its earlier choice.
      structuredContent: { query, pickerId: randomUUID() },
    }),
  );

  registerAppResource(server, 'GIF picker', PICKER_URI, { description: 'Grid of GIPHY results' }, async () => ({
    contents: [
      {
        uri: PICKER_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: pickerHtml(config),
        _meta: { ui: { csp: CSP, prefersBorder: false } },
      },
    ],
  }));

  return server;
}
