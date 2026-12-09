import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverSources } from './lookup.ts';

const image = (width: number, height: number) => ({ url: 'wiki', ratio: width / height });
const first = (...args: Parameters<typeof coverSources>) => coverSources(...args)[0];

test('upright box art from Wikipedia comes first', () => {
  assert.equal(first(image(273, 365), '1', 'ps5'), 'wiki');
});

test('a wide banner is never used, with or without Steam', () => {
  const sources = coverSources(image(417, 239), '2521380', 'ps5');
  assert.ok(sources.length === 2 && sources.every((u) => u.includes('/2521380/library_600x900')));
  assert.deepEqual(coverSources(image(436, 229), null, 'ps5'), []);
});

test('a square icon gives way to Steam, and is kept when there is nothing better', () => {
  assert.match(first(image(316, 316), '367520', 'switch'), /steam/);
  assert.equal(first(image(250, 250), null, 'ps4'), 'wiki');
});

test('DS and Game Boy boxes are about square, so Wikipedia wins there', () => {
  assert.equal(first(image(334, 299), '1', 'ds'), 'wiki');
  assert.equal(first(image(320, 322), '1', 'gb'), 'wiki');
});
