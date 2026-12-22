import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { byId, GiphyError, imageUrl, PAGE_SIZE, search, type Gif, type GiphyConfig } from './giphy.ts';
import { clean, gifLabel, gifMessage } from './message.ts';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = element('root');
const grid = element('grid');
const chosen = element('chosen');
const chosenImage = element<HTMLImageElement>('chosen-image');
const status = element('status');
const credit = element<HTMLAnchorElement>('credit');
const retry = element<HTMLButtonElement>('retry');
const more = element<HTMLButtonElement>('more');

const config = JSON.parse(element('config').textContent!) as GiphyConfig;
const prefersStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = new App({ name: 'gif-picker', version: '0.2.0' });

let query = '';
let requestId = '';
let pickerId = '';
let started = false;
let settled = false; // pick_gif has ended, so a choice has to go as a message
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
    if (!pickerId) return;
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
    chosen.focus();
    void send();
  };
  return button;
}

async function loadGrid() {
  const load = ++latestLoad;
  picked = undefined;
  chosen.hidden = retry.hidden = more.hidden = true;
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
  chosen.hidden = false;
  status.textContent = '';
}

/** Hands the choice to the waiting pick_gif call. Returns false if none is waiting. */
async function submit(gif: Gif): Promise<boolean> {
  const { structuredContent } = await app.callServerTool({
    name: 'submit_pick',
    arguments: {
      request_id: requestId,
      gif_id: gif.id,
      title: clean(gif.title, 120),
      description: clean(gif.alt_text, 300),
    },
  });
  settled = true;
  return structuredContent?.delivered === true;
}

async function send() {
  const gif = picked;
  if (!gif) return;
  retry.hidden = true;
  let text = '';
  try {
    if (!settled && (await submit(gif))) return;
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

async function showById(id: string) {
  const load = ++latestLoad;
  try {
    const gif = await byId(config, id);
    if (load === latestLoad) showChosen(gif);
  } catch (error) {
    if (load !== latestLoad) return;
    grid.replaceChildren();
    status.textContent = errorText(error);
  }
}

function openGrid() {
  if (started) return;
  started = true;
  void loadGrid();
}

/** The picker can load before pick_gif reaches the server, so this asks more than once. */
async function announce() {
  for (let attempt = 0; attempt < 8 && !settled; attempt++) {
    try {
      const { structuredContent } = await app.callServerTool({
        name: 'picker_opened',
        arguments: { request_id: requestId },
      });
      if (structuredContent?.waiting === true) return openGrid();
    } catch {
      return; // The server stops waiting by itself, and the result then opens the grid.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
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
credit.onclick = (event) => {
  event.preventDefault();
  void app.openLink({ url: credit.href });
};

app.addEventListener('hostcontextchanged', applyHostContext);
app.addEventListener('toolinput', ({ arguments: input }) => {
  if (settled || typeof input?.query !== 'string' || typeof input.request_id !== 'string') return;
  query = input.query.trim();
  requestId = input.request_id;
  void announce();
});
app.addEventListener('toolcancelled', () => {
  settled = true;
  if (query) openGrid();
});
app.addEventListener('toolresult', ({ structuredContent, isError }) => {
  settled = true;
  const result = structuredContent as { query?: string; pickerId?: string; gifId?: string } | undefined;
  if (isError || !result?.query || !result.pickerId) {
    if (started) return;
    grid.replaceChildren();
    status.textContent = 'The picker couldn’t open.';
    return;
  }
  query = result.query;
  pickerId = result.pickerId;
  const id = result.gifId ?? (started ? undefined : saved.get());
  if (!id) return openGrid();
  if (picked?.id === id) return;
  started = true;
  void showById(id);
});

showSkeleton();
void app.connect().then(() => applyHostContext(app.getHostContext() ?? {}));
