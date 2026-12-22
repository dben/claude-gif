import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { connect, startServer } from './helpers.ts';

const colors = ['#c0563b', '#3b7dc0', '#4f9a5b', '#b08a2e', '#7a4fb0', '#2e9a97', '#b04f7e', '#5b6470'];
const gif = (n: number) => ({
  id: `gif${n}`,
  title: `Test GIF ${n}`,
  alt_text: `Colored card number ${n}`,
  images: {
    fixed_width: { url: `https://media${n % 5}.giphy.com/${n}.gif`, webp: `https://media${n % 5}.giphy.com/${n}.webp` },
    downsized_medium: { url: `https://media0.giphy.com/${n}.gif` },
  },
});

test('the picker searches, sends the choice and remembers it', { timeout: 60_000 }, async (t) => {
  const client = await connect(t, await startServer(t));
  const result = await client.callTool({ name: 'pick_gif', arguments: { query: 'kylo ren more' } });
  const { contents } = await client.readResource({ uri: 'ui://gif-picker/picker.html' });
  const { text: html, _meta } = contents[0] as unknown as { text: string; _meta: { ui: { csp: object } } };
  const hostScript = await build({ entryPoints: ['test/host.ts'], bundle: true, format: 'iife', write: false });

  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 720, height: 640 } });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('429')) problems.push(message.text());
  });

  let limited = false;
  const searches: URLSearchParams[] = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    if (url.hostname === 'host.test') return route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><body></body>' });
    if (url.hostname === 'api.giphy.com') {
      if (limited) return route.fulfill({ status: 429, headers, json: {} });
      if (!url.pathname.endsWith('/search')) {
        return route.fulfill({ headers, json: { data: gif(Number(url.pathname.match(/gif(\d+)$/)![1])) } });
      }
      searches.push(url.searchParams);
      const offset = Number(url.searchParams.get('offset'));
      return route.fulfill({ headers, json: { data: Array.from({ length: offset ? 3 : 8 }, (_, i) => gif(offset + i)) } });
    }
    const n = parseInt(url.pathname.slice(1), 10);
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="${colors[n % 8]}"/><text x="160" y="150" font-size="80" text-anchor="middle" fill="#fff">${n}</text></svg>`,
    });
  });

  await page.goto('https://host.test/');
  await page.addScriptTag({ content: hostScript.outputFiles[0].text });
  const mount = (toolResult: object, theme = 'light') =>
    page.evaluate(([...args]) => (window as any).mount(...args), [html, _meta.ui.csp, toolResult, theme] as const);
  const newResult = () => client.callTool({ name: 'pick_gif', arguments: { query: 'a lotta fruit' } });
  const messages = () => page.evaluate(() => (window as any).messages as string[]);
  const frame = page.frameLocator('iframe');
  const gifs = frame.locator('.gif');
  const shot = async (name: string) => {
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  };

  await mount(result);
  await gifs.nth(7).waitFor();
  assert.equal(searches[0].get('q'), 'kylo ren more');
  assert.equal(searches[0].get('api_key'), 'test-key');
  await shot('grid-light');

  await frame.getByRole('button', { name: 'More' }).click();
  await frame.getByRole('button', { name: 'Colored card number 8' }).waitFor();
  assert.equal(await gifs.count(), 3);
  await frame.getByRole('button', { name: 'Back to start' }).click();

  await frame.getByRole('button', { name: 'Colored card number 2' }).click();
  await frame.locator('#chosen img').waitFor();
  assert.deepEqual(await messages(), [
    'Sending a GIF: Test GIF 2\nDescription: Colored card number 2\nSearch: kylo ren more\nhttps://giphy.com/gifs/gif2',
  ]);
  await shot('chosen-light');

  // A reloaded conversation shows the same choice without sending it again.
  await mount(result, 'dark');
  await frame.locator('#chosen img[alt="Colored card number 2"]').waitFor();
  assert.equal((await messages()).length, 1);

  await page.setViewportSize({ width: 340, height: 700 });
  await mount(await newResult(), 'dark');
  await gifs.nth(7).waitFor();
  await shot('grid-dark-narrow');

  await page.evaluate(() => void ((window as any).refuse = true));
  await gifs.nth(4).click();
  await frame.getByText('Claude didn’t take the message.').waitFor();
  await page.evaluate(() => void ((window as any).refuse = false));
  await frame.getByRole('button', { name: 'Send again' }).click();
  await page.waitForFunction(() => (window as any).messages.length === 2);

  limited = true;
  await mount(await newResult());
  await frame.getByText('hourly limit').waitFor();
  limited = false;
  await frame.getByRole('button', { name: 'Try again' }).click();
  await gifs.nth(7).waitFor();
  assert.deepEqual(problems, []);
});
