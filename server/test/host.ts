// A minimal MCP Apps host for the browser test. It applies the server's CSP, as Claude does.
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';

interface HostWindow {
  messages: string[];
  refuse: boolean;
  bridge: AppBridge;
  callServerTool(params: object): Promise<any>;
  mount(
    html: string,
    csp: { connectDomains: string[]; resourceDomains: string[] },
    call: { input?: any; result?: any },
    theme: 'light' | 'dark',
  ): Promise<void>;
}
const host = window as unknown as HostWindow;
host.messages = [];
host.refuse = false;

host.mount = async (html, csp, { input, result }, theme) => {
  document.querySelector('iframe')?.remove();
  document.documentElement.style.colorScheme = theme;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'border:0;width:100%;height:600px';
  document.body.append(frame);
  const policy =
    `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; ` +
    `connect-src ${csp.connectDomains.join(' ')}; img-src ${csp.resourceDomains.join(' ')}; font-src ${csp.resourceDomains.join(' ')}`;

  const bridge = new AppBridge(null, { name: 'test-host', version: '1.0.0' }, { message: { text: {} }, openLinks: {}, serverTools: {} }, {
    hostContext: { theme },
  });
  host.bridge = bridge;
  bridge.oncalltool = (params) => host.callServerTool(params);
  bridge.oninitialized = async () => {
    if (input) await bridge.sendToolInput({ arguments: input });
    if (result) await bridge.sendToolResult(result);
  };
  bridge.onsizechange = ({ height }) => {
    if (height) frame.style.height = `${height}px`;
  };
  bridge.onmessage = async ({ content }) => {
    if (host.refuse) return { isError: true };
    host.messages.push(content.map((block: { type: string; text?: string }) => (block.type === 'text' ? block.text : block.type)).join('\n'));
    return {};
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
  frame.srcdoc = html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`);
};
