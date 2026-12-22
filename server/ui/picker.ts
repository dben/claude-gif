import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { byId, GiphyError, imageUrl, PAGE_SIZE, search, type Gif, type GiphyConfig } from './giphy.ts';
import { gifLabel, gifMessage } from './message.ts';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = element('root');
const grid = element('grid');
const chosen = element('chosen');
const chosenImage = element<HTMLImageElement>('chosen-image');
const status = element('status');
const credit = element<HTMLAnchorElement>('credit');
const retry = element<HTMLButtonElement>('retry');
const more = element<HTMLButtonElement>('more');
const change = element<HTMLButtonElement>('change');

const config = JSON.parse(element('config').textContent!) as GiphyConfig;
const prefersStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = new App({ name: 'gif-picker', version: '0.1.0' });

let query = '';
let pickerId = '';
let offset = 0;
let picked: Gif | undefined;
let latestLoad = 0;

// Only the GIF's ID is kept, because GIPHY doesn't allow caching its responses.
// Storage can be blocked in the sandbox, and then a reloaded picker shows the grid again.
const saved = {
  key: () => `gif-picker:${pickerId}`,
  get(): string | null {
    try {
      return localStorage.getItem(this.key());
    } catch {
      return null;
    }
  },
  set(id: string) {
    try {
      localStorage.setItem(this.key(), id);
    } catch {}
  },
};

function errorText(error: unknown): string {
  if (error instanceof GiphyError) {
    if (error.status === 429) return 'GIPHY’s hourly limit is used up. Try again later.';
    if (error.status === 401 || error.status === 403) return 'GIPHY rejected the API key.';
  }
  return 'GIPHY couldn’t be reached.';
}

function showSkeleton() {
  grid.replaceChildren(
    ...Array.from({ length: PAGE_SIZE }, () => Object.assign(document.createElement('div'), { className: 'skeleton' })),
  );
}

function gifButton(gif: Gif): HTMLButtonElement {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'gif' });
  button.append(Object.assign(document.createElement('img'), { src: imageUrl(gif, 'grid', prefersStill), alt: gifLabel(gif) }));
  button.onclick = () => {
    showChosen(gif);
    saved.set(gif.id);
    change.focus();
    void send();
  };
  return button;
}

async function loadGrid() {
  const load = ++latestLoad;
  picked = undefined;
  chosen.hidden = change.hidden = retry.hidden = more.hidden = true;
  grid.hidden = false;
  status.textContent = '';
  showSkeleton();
  try {
    const gifs = await search(config, query, offset);
    if (load !== latestLoad) return;
    grid.replaceChildren(...gifs.map(gifButton));
    more.hidden = gifs.length < PAGE_SIZE && offset === 0;
    more.textContent = gifs.length < PAGE_SIZE ? 'Back to start' : 'More';
    if (!gifs.length) status.textContent = offset ? 'No more GIFs.' : `No GIFs found for “${query}”.`;
    offset = gifs.length < PAGE_SIZE ? 0 : offset + PAGE_SIZE;
  } catch (error) {
    if (load !== latestLoad) return;
    grid.replaceChildren();
    status.textContent = errorText(error);
    more.textContent = 'Try again';
    more.hidden = false;
  }
}

function showChosen(gif: Gif) {
  latestLoad++;
  picked = gif;
  chosenImage.src = imageUrl(gif, 'chosen', prefersStill);
  chosenImage.alt = gifLabel(gif);
  grid.hidden = more.hidden = retry.hidden = true;
  chosen.hidden = change.hidden = false;
  status.textContent = '';
}

async function send() {
  const gif = picked;
  if (!gif) return;
  retry.hidden = true;
  let text = '';
  try {
    const { isError } = await app.sendMessage({ role: 'user', content: [{ type: 'text', text: gifMessage(gif, query) }] });
    if (isError) text = 'Claude didn’t take the message.';
  } catch {
    // The SDK stops waiting after a minute, but Claude can still have the message.
    text = 'Claude hasn’t confirmed the message.';
  }
  if (picked !== gif) return;
  status.textContent = text;
  retry.hidden = !text;
}

async function start() {
  const id = saved.get();
  if (!id) return loadGrid();
  const load = ++latestLoad;
  showSkeleton();
  try {
    const gif = await byId(config, id);
    if (load === latestLoad) showChosen(gif);
  } catch {
    if (load === latestLoad) await loadGrid();
  }
}

type HostContext = NonNullable<ReturnType<App['getHostContext']>>;

function applyHostContext(context: Partial<HostContext>) {
  if (context.theme) applyDocumentTheme(context.theme);
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
  if (context.safeAreaInsets) {
    const { top, right, bottom, left } = context.safeAreaInsets;
    root.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  }
}

more.onclick = () => void loadGrid();
retry.onclick = () => void send();
change.onclick = () => {
  offset = 0;
  void loadGrid();
};
credit.onclick = (event) => {
  event.preventDefault();
  void app.openLink({ url: credit.href });
};

app.addEventListener('hostcontextchanged', applyHostContext);
app.addEventListener('toolresult', ({ structuredContent, isError }) => {
  const result = structuredContent as { query?: string; pickerId?: string } | undefined;
  if (isError || !result?.query || !result.pickerId) {
    grid.replaceChildren();
    status.textContent = 'The picker couldn’t open.';
    return;
  }
  if (result.pickerId === pickerId) return;
  ({ query, pickerId } = result as { query: string; pickerId: string });
  offset = 0;
  void start();
});

showSkeleton();
void app.connect().then(() => applyHostContext(app.getHostContext() ?? {}));
