import assert from 'node:assert/strict';
import { request } from 'node:http';
import { test } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { connect, startServer } from './helpers.ts';

test('pick_gif links to the picker and leaves the key out of the tool result', async (t) => {
  const client = await connect(t, await startServer(t, { WAIT_FOR_PICK: 'false' }));
  const { tools } = await client.listTools();
  const ui = tools[0]._meta?.ui as { resourceUri: string };
  assert.equal(tools[0].name, 'pick_gif');

  const result = await client.callTool({ name: 'pick_gif', arguments: { query: ' kylo ren more ', request_id: 'abc12345' } });
  assert.equal((result.structuredContent as { query: string }).query, 'kylo ren more');
  assert.doesNotMatch(JSON.stringify(result), /test-key/);

  const { contents } = await client.readResource({ uri: ui.resourceUri });
  const { mimeType, text } = contents[0] as { mimeType: string; text: string };
  assert.equal(mimeType, 'text/html;profile=mcp-app');
  assert.match(text, /\{"apiKey":"test-key","rating":"pg-13"\}/);
});

test('pick_gif rejects searches that GIPHY would refuse', async (t) => {
  const client = await connect(t, await startServer(t));
  for (const query of ['   ', 'x'.repeat(51)]) {
    assert.equal((await client.callTool({ name: 'pick_gif', arguments: { query, request_id: 'abc12345' } })).isError, true);
  }
});

test('only allowed hosts reach /mcp, while /healthz answers any host', async (t) => {
  const base = await startServer(t, { ALLOWED_HOSTS: 'gif.example.com' });
  const statusFor = (path: string, method: string, host: string) =>
    new Promise((resolve, reject) => {
      request(new URL(path, base), { method, headers: { host } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
        .on('error', reject)
        .end();
    });
  assert.equal(await statusFor('/healthz', 'GET', '10.0.0.1:3000'), 200);
  assert.equal(await statusFor('/mcp', 'POST', 'evil.example.com'), 403);
  assert.equal(await statusFor('/mcp', 'GET', 'gif.example.com'), 405);
});

test('configuration errors name the setting', () => {
  assert.throws(() => loadConfig({}), /GIPHY_API_KEY/);
  assert.throws(() => loadConfig({ GIPHY_API_KEY: 'k', GIPHY_RATING: 'x' }), /GIPHY_RATING/);
  assert.throws(() => loadConfig({ GIPHY_API_KEY: 'k', WAIT_FOR_PICK: 'x' }), /WAIT_FOR_PICK/);
  assert.throws(() => loadConfig({ GIPHY_API_KEY: 'k', PORT: 'x' }), /PORT/);
});

test('a waiting call sends headers at once and keeps the connection busy', { timeout: 30_000 }, async (t) => {
  const base = await startServer(t);
  const post = (name: string, args: object) =>
    fetch(new URL('/mcp', base), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
  const sent = Date.now();
  const response = await post('pick_gif', { query: 'more', request_id: 'keep1234' });
  assert.ok(Date.now() - sent < 2000);
  await (await post('picker_opened', { request_id: 'keep1234' })).text();
  const { value } = await response.body!.getReader().read();
  assert.equal(new TextDecoder().decode(value), ': keepalive\n\n');
});
