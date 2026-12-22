import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, gifMessage } from '../ui/message.ts';

test('the message carries the title, description, search and link', () => {
  assert.equal(
    gifMessage({ id: 'abc123', title: 'Angry More GIF', alt_text: 'A man in a dark cape shouts "more"', images: {} }, 'kylo ren more'),
    'Sending a GIF: Angry More GIF\nDescription: A man in a dark cape shouts "more"\nSearch: kylo ren more\nhttps://giphy.com/gifs/abc123',
  );
});

test('titles are reduced to one short, visible line', () => {
  assert.equal(clean('a\n\n\n\nb\u200b\u00adc \t d', 50), 'a bc d');
  assert.equal(clean('😀'.repeat(10), 4), '😀😀😀…');
  assert.match(gifMessage({ id: 'x', title: '', images: {} }, 'q'), /^Sending a GIF: Untitled GIF\nSearch: q\n/);
});
