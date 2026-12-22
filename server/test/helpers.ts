import { spawn } from 'node:child_process';
import { once } from 'node:events';
import type { TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

export async function startServer(t: TestContext, env: Record<string, string> = {}): Promise<string> {
  const child = spawn(process.execPath, ['dist/server.cjs'], {
    env: { ...process.env, GIPHY_API_KEY: 'test-key', PORT: '0', ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => void child.kill());
  const [line] = await once(child.stdout, 'data');
  return `http://127.0.0.1:${/port (\d+)/.exec(String(line))![1]}`;
}

export async function connect(t: TestContext, base: string): Promise<Client> {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)));
  t.after(() => client.close());
  return client;
}
