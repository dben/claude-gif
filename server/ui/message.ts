import type { Gif } from './giphy.ts';

type Caption = Pick<Gif, 'id' | 'title' | 'alt_text'>;

/** Claude refuses messages with invisible characters or long runs of whitespace. */
export function clean(text: string | undefined, maxLength: number): string {
  const plain = (text ?? '')
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .replace(/[\p{Cf}\p{Cs}\p{Co}]/gu, '')
    .trim();
  const characters = [...plain];
  return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join('')}…` : plain;
}

export function gifLabel(gif: Caption): string {
  return clean(gif.alt_text, 300) || clean(gif.title, 120) || 'Untitled GIF';
}

export function gifMessage(gif: Caption, query: string): string {
  const title = clean(gif.title, 120) || 'Untitled GIF';
  const description = clean(gif.alt_text, 300);
  return [
    `Sending a GIF: ${title}`,
    ...(description && description !== title ? [`Description: ${description}`] : []),
    `Search: ${clean(query, 50)}`,
    `https://giphy.com/gifs/${encodeURIComponent(gif.id)}`,
  ].join('\n');
}
