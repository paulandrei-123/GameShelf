import assert from 'node:assert/strict';
import { test } from 'node:test';
import { genresFromLabels } from './catalog.ts';
import { compareTitles, matchesQuery, shortIntro, similarTitles, titleKey, titleStartsWith, withoutEdition } from './text.ts';

test('search finds a game however it is typed', () => {
  const cases: Array<[title: string, query: string]> = [
    ['Bloodborne', 'blood'],
    ['Bloodborne', 'bloodbrone'],
    ["Marvel's Spider-Man", 'spiderman'],
    ["Marvel's Spider-Man", 'spider man'],
    ['Pokémon Platinum', 'pokemon plat'],
    ['God of War III', 'god of war 3'],
    ['Uncharted 2: Among Thieves', 'uncharted ii'],
    ['The Last of Us Part II', 'last of us part 2'],
    ['Witcher 3', 'the witcher 3'],
    ['Ratchet & Clank', 'ratchet and clank'],
    ["Demon's Souls", 'demons souls'],
    ['The Legend of Zelda: Breath of the Wild', 'zelda wild'],
    ['Final Fantasy X', 'final fantasy 10'],
  ];
  for (const [title, query] of cases) assert.ok(matchesQuery(title, query), `${query} -> ${title}`);
});

test('search does not match a different game', () => {
  assert.ok(!matchesQuery('God of War III', 'god of war 2'));
  assert.ok(!matchesQuery('Uncharted 2: Among Thieves', 'uncharted 4'));
  assert.ok(!matchesQuery('Bloodborne', 'elden'));
});

test('same game, different spelling, has one key', () => {
  assert.equal(titleKey('The Last of Us Part II'), titleKey('Last of Us: Part 2'));
  assert.equal(titleKey('Ratchet & Clank'), titleKey('Ratchet and Clank'));
  assert.notEqual(titleKey('God of War II'), titleKey('God of War III'));
});

test('other editions count as similar, in both directions', () => {
  assert.ok(similarTitles('The Witcher 3: Wild Hunt', 'Witcher 3'));
  assert.ok(similarTitles('Witcher 3', 'The Witcher 3: Wild Hunt – Complete Edition'));
  assert.ok(!similarTitles('Horizon Zero Dawn', 'Horizon Forbidden West'));
});

test('titles sort without the article and by number', () => {
  const sorted = ['Uncharted 10', 'The Last of Us', 'Uncharted 2', 'Moss'].sort(compareTitles);
  assert.deepEqual(sorted, ['The Last of Us', 'Moss', 'Uncharted 2', 'Uncharted 10']);
});

test('Wikidata genres fold into the short list', () => {
  assert.deepEqual(genresFromLabels(['action-adventure game', 'action game', 'survival horror']), ['Action-adventure', 'Horror']);
  assert.deepEqual(genresFromLabels(['kart racing game', 'crossover fiction']), ['Racing']);
  assert.deepEqual(genresFromLabels(['3D platform game']), ['Platformer']);
  assert.deepEqual(genresFromLabels(['role-playing video game', 'monster-taming game']), ['RPG']);
  assert.deepEqual(genresFromLabels(['adventure video game']), ['Adventure']);
});

test('a description is the first paragraph, plus the second when the first is short', () => {
  const long = 'Long enough. '.repeat(35).trim();
  assert.equal(shortIntro('Short one.\nMore about it.\nSales figures.'), 'Short one.\n\nMore about it.');
  assert.equal(shortIntro(`${long}\nMore about it.`), long);
  assert.equal(shortIntro(''), '');
  const cut = shortIntro('A whole sentence here. '.repeat(80));
  assert.ok(cut.length <= 1001 && cut.endsWith('here.'));
});

test('edition names are taken off the end, and only there', () => {
  const cases: Array<[title: string, base: string]> = [
    ['The Witcher 3: Wild Hunt - Game of the Year Edition', 'The Witcher 3: Wild Hunt'],
    ['Sekiro: Shadows Die Twice GOTY Edition', 'Sekiro: Shadows Die Twice'],
    ['Resident Evil 7: Biohazard Gold Edition', 'Resident Evil 7: Biohazard'],
    ['Pokémon HeartGold Version', 'Pokémon HeartGold'],
    ['Zelda: Breath of the Wild – Nintendo Switch 2 Edition', 'Zelda: Breath of the Wild'],
    ["Ghost of Tsushima Director's Cut", 'Ghost of Tsushima'],
    ['Dark Souls III The Fire Fades Edition', 'Dark Souls III The Fire Fades'],
    ['Bloodborne', 'Bloodborne'],
    ['Mario Kart 8 Deluxe', 'Mario Kart 8 Deluxe'],
    ['Pokémon Gold', 'Pokémon Gold'],
  ];
  for (const [title, base] of cases) assert.equal(withoutEdition(title), base);
});

test('a title starts with another only on whole words', () => {
  assert.ok(titleStartsWith('Dark Souls III The Fire Fades', 'Dark Souls 3'));
  assert.ok(!titleStartsWith('Dark Souls III', 'Dark Soul'));
  assert.ok(!titleStartsWith('Dark Souls', 'Dark Souls III'));
});
