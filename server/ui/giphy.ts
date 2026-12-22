export const PAGE_SIZE = 8;

interface Rendition {
  url?: string;
  webp?: string;
}

export interface Gif {
  id: string;
  title?: string;
  alt_text?: string;
  images: Record<string, Rendition | undefined>;
}

export interface GiphyConfig {
  apiKey: string;
  rating: string;
}

export class GiphyError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`GIPHY answered ${status}`);
    this.status = status;
  }
}

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const response = await fetch(`https://api.giphy.com/v1/gifs/${path}?${new URLSearchParams(params)}`);
  if (!response.ok) throw new GiphyError(response.status);
  return ((await response.json()) as { data: T }).data;
}

export function search(config: GiphyConfig, query: string, offset: number): Promise<Gif[]> {
  return get<Gif[]>('search', {
    api_key: config.apiKey,
    q: query,
    rating: config.rating,
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
}

export function byId(config: GiphyConfig, id: string): Promise<Gif> {
  return get<Gif>(encodeURIComponent(id), { api_key: config.apiKey });
}

/** Picks a small rendition for the grid or a larger one for the chosen GIF. */
export function imageUrl(gif: Gif, size: 'grid' | 'chosen', still: boolean): string {
  const { images } = gif;
  const small = images.fixed_width;
  const url = still
    ? (size === 'chosen' ? images.downsized_still?.url : undefined) || images.fixed_width_still?.url
    : size === 'chosen'
      ? images.downsized_medium?.url
      : small?.webp;
  return url || small?.url || images.original?.url || '';
}
