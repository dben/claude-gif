import express, { type Request, type Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { hostHeaderValidation } from '@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js';
import { loadConfig } from './config.ts';
import { buildMcpServer } from './mcp.ts';

const config = loadConfig(process.env);
const app = express();
app.disable('x-powered-by');

// Kubernetes probes use the pod IP as the host, so this route comes before the host check.
app.get('/healthz', (_req, res) => void res.send('ok'));

app.use(hostHeaderValidation(config.allowedHosts));
app.use(express.json({ limit: '100kb' }));

// Stateless: each request gets its own server, so any replica can answer.
app.post('/mcp', async (req: Request, res: Response) => {
  const server = buildMcpServer(config);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP request failed', error);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
    }
  }
});

app.all('/mcp', (_req, res) => {
  res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
});

const listener = app.listen(config.port, '0.0.0.0', (error) => {
  if (error) throw error;
  const address = listener.address();
  console.log(`gif-picker listening on port ${typeof address === 'object' ? address?.port : address}`);
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => listener.close(() => process.exit(0)));
}
