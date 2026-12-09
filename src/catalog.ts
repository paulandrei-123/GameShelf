// The fixed lists the app works with. Add a platform or genre here and it shows up everywhere.

export interface Platform {
  id: string;
  label: string;
  /** Wikidata item, used to pre-select the platform when a game is looked up. */
  wikidata?: string;
  /** Colours of the strip above each cover. */
  band: string;
  ink: string;
}

export const PLATFORMS: Platform[] = [
  { id: 'ps3', label: 'PS3', wikidata: 'Q10683', band: '#4a4e55', ink: '#ffffff' },
  { id: 'ps4', label: 'PS4', wikidata: 'Q5014725', band: '#0b57b7', ink: '#ffffff' },
  { id: 'psvr', label: 'PSVR', band: '#1e2f78', ink: '#ffffff' },
  { id: 'ps5', label: 'PS5', wikidata: 'Q63184502', band: '#f3f5f8', ink: '#14181d' },
  { id: 'psvr2', label: 'PSVR2', band: '#cdd6e4', ink: '#14181d' },
  { id: 'vita', label: 'PS Vita', wikidata: 'Q188808', band: '#1b7fc4', ink: '#ffffff' },
  { id: 'ds', label: 'DS', wikidata: 'Q170323', band: '#23262b', ink: '#ffffff' },
  { id: '3ds', label: '3DS', wikidata: 'Q203597', band: '#8e1f2f', ink: '#ffffff' },
  { id: 'switch', label: 'Switch', wikidata: 'Q19610114', band: '#e01020', ink: '#ffffff' },
  { id: 'switch2', label: 'Switch 2', wikidata: 'Q122761124', band: '#b0101c', ink: '#ffffff' },
  { id: 'gb', label: 'Game Boy', wikidata: 'Q186437', band: '#69722c', ink: '#ffffff' },
  { id: 'gbc', label: 'Game Boy Color', wikidata: 'Q203992', band: '#6a3d9a', ink: '#ffffff' },
  { id: 'gba', label: 'Game Boy Advance', wikidata: 'Q188642', band: '#43409c', ink: '#ffffff' },
];

const platformById = new Map(PLATFORMS.map((p) => [p.id, p]));

export const getPlatform = (id: string): Platform =>
  platformById.get(id) ?? { id, label: id, band: '#4a4e55', ink: '#ffffff' };

export const STATUSES = [
  { id: 'sealed', label: 'Sealed' },
  { id: 'unplayed', label: 'Not played' },
  { id: 'played', label: 'Played' },
  { id: 'finished', label: 'Finished' },
] as const;

export type Status = (typeof STATUSES)[number]['id'];

export const statusLabel = (id: Status): string =>
  STATUSES.find((s) => s.id === id)?.label ?? id;

// Wikidata has hundreds of genre names; these rules fold them into a list short enough to filter by.
const GENRE_RULES: Array<[genre: string, pattern: RegExp]> = [
  ['Action-adventure', /action-adventure|metroidvania/],
  ['Action', /\baction (video )?game|hack and slash|beat 'em up|soulslike/],
  ['Adventure', /(?<!action-)adventure|visual novel|interactive (film|movie|drama)|walking sim/],
  ['Platformer', /platform/],
  ['RPG', /role-playing|\brpg\b|monster-taming/],
  ['Shooter', /shooter|shoot 'em up/],
  ['Racing', /racing|\bkart\b|driving/],
  ['Sports', /sport|football|soccer|basketball|golf|tennis|skateboard|snowboard/],
  ['Fighting', /fighting/],
  ['Puzzle', /puzzle/],
  ['Horror', /horror/],
  ['Stealth', /stealth/],
  ['Strategy', /strategy|tactical role|tactics|tower defense/],
  ['Simulation', /simulat|sandbox|farming/],
  ['Party', /party|minigame/],
  ['Music', /music|rhythm|dance|dancing/],
  ['Educational', /education|brain|quiz/],
  ['Fitness', /fitness|exergam/],
];

export const GENRES = GENRE_RULES.map(([genre]) => genre);

export const genresFromLabels = (labels: string[]): string[] => {
  const found = new Set<string>();
  for (const label of labels) {
    for (const [genre, pattern] of GENRE_RULES) {
      if (pattern.test(label.toLowerCase())) found.add(genre);
    }
  }
  if (found.has('Action-adventure')) {
    found.delete('Action');
    found.delete('Adventure');
  }
  return GENRES.filter((g) => found.has(g));
};
