// Titles, genres and most covers come from Wikipedia and Wikidata; where Wikipedia has no upright
// box art, Steam usually does. All of them allow requests straight from the browser, without a key.
import { genresFromLabels, PLATFORMS } from './catalog.ts';
import { prepareCover } from './images.ts';
import { shortIntro, similarTitles, titleKey, titleStartsWith, withoutEdition } from './text.ts';

export interface Candidate {
  title: string;
  /** Exact name of the Wikipedia page, with "(2018 video game)" and the like. */
  page: string;
  description: string;
  /** Wikipedia's picture. Often the box, sometimes a square icon or a wide banner. */
  image: { url: string; ratio: number } | null;
  wikidataId: string | null;
}

export interface GameFacts {
  genres: string[];
  /** Ids from the catalog, not every platform the game exists on. */
  platforms: string[];
  steamId: string | null;
}

const api = async (host: string, params: Record<string, string>, signal?: AbortSignal) => {
  const query = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  const response = await fetch(`https://${host}/w/api.php?${query}`, { signal });
  if (!response.ok) throw new Error(`${host} answered ${response.status}`);
  return response.json();
};

interface WikiPage {
  title: string;
  index: number;
  description?: string;
  thumbnail?: { source: string; width: number; height: number };
  pageprops?: { wikibase_item?: string };
}

const IS_GAME = /\bgames?\b|remake|remaster|compilation|expansion/i;
// "Video game series" is out; "FIFA series football simulation video game" and "Compilation of video
// game series" are in.
const NOT_A_GAME =
  /(?<!^compilation.*)series(?!.*\bgames?$)|franchise|character|compan|corporation|developer|designer|director|award|console|magazine|soundtrack|film|topics/i;

const cleanTitle = (title: string): string => title.replace(/\s*\((?:[^)]*\bgame\b[^)]*|\d{4})\)$/i, '');

const PAGE_PROPS = {
  action: 'query',
  prop: 'pageimages|description|pageprops',
  piprop: 'thumbnail',
  pithumbsize: '500',
  pilicense: 'any',
  ppprop: 'wikibase_item',
};

const toCandidates = (pages: WikiPage[] = []): Candidate[] =>
  pages
    .filter((p) => p.description && IS_GAME.test(p.description) && !NOT_A_GAME.test(p.description))
    .sort((a, b) => a.index - b.index)
    .map((p) => ({
      title: cleanTitle(p.title),
      page: p.title,
      description: p.description!,
      image: p.thumbnail ? { url: p.thumbnail.source, ratio: p.thumbnail.width / p.thumbnail.height } : null,
      wikidataId: p.pageprops?.wikibase_item ?? null,
    }));

export const searchGames = async (title: string, signal?: AbortSignal): Promise<Candidate[]> => {
  const search = { generator: 'search', gsrsearch: `${withoutEdition(title)} video game`, gsrlimit: '12' };
  const data = await api('en.wikipedia.org', { ...PAGE_PROPS, ...search }, signal);
  return toCandidates(data.query?.pages);
};

/** Editions often have no page of their own: "Mario Kart 8 Deluxe" leads to "Mario Kart 8". */
const followRedirect = async (title: string): Promise<Candidate | undefined> => {
  const data = await api('en.wikipedia.org', { ...PAGE_PROPS, titles: title, redirects: '1' });
  return toCandidates(data.query?.pages)[0];
};

/** Empty when the page has no introduction. */
export const getDescription = async (page: string): Promise<string> => {
  const data = await api('en.wikipedia.org', {
    action: 'query',
    titles: page,
    redirects: '1',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
  });
  return shortIntro(data.query?.pages?.[0]?.extract ?? '');
};

/** Keeps "Mario Kart 8 Deluxe" when the page picked for it is called "Mario Kart 8". */
export const preferredTitle = (typed: string, found: string): string =>
  titleKey(typed) !== titleKey(found) && titleKey(typed).startsWith(titleKey(found)) ? typed : found;

interface Claim {
  mainsnak?: { datavalue?: { value?: string | { id?: string } } };
}

const claimValues = async (entity: string, property: string): Promise<string[]> => {
  const data = await api('www.wikidata.org', { action: 'wbgetclaims', entity, property });
  const claims: Claim[] = data.claims?.[property] ?? [];
  return claims.flatMap((c) => {
    const value = c.mainsnak?.datavalue?.value;
    return (typeof value === 'string' ? value : value?.id) ?? [];
  });
};

export const getFacts = async (wikidataId: string): Promise<GameFacts> => {
  const [genreIds, platformIds, steamIds] = await Promise.all([
    claimValues(wikidataId, 'P136'),
    claimValues(wikidataId, 'P400'),
    claimValues(wikidataId, 'P1733'),
  ]);
  let labels: string[] = [];
  if (genreIds.length > 0) {
    const data = await api('www.wikidata.org', {
      action: 'wbgetentities',
      ids: genreIds.slice(0, 50).join('|'),
      props: 'labels',
      languages: 'en|mul',
    });
    const entities: Array<{ labels?: Record<string, { value: string }> }> = Object.values(data.entities ?? {});
    labels = entities.flatMap((e) => (e.labels?.en ?? e.labels?.mul)?.value ?? []);
  }
  return {
    genres: genresFromLabels(labels),
    platforms: PLATFORMS.filter((p) => p.wikidata && platformIds.includes(p.wikidata)).map((p) => p.id),
    steamId: steamIds.find((id) => /^\d+$/.test(id)) ?? null,
  };
};

const NO_FACTS: GameFacts = { genres: [], platforms: [], steamId: null };

/** These boxes really are about square, so a square picture is the right one. */
const SQUARE_BOXES = new Set(['ds', '3ds', 'gb', 'gbc', 'gba']);

/** Where to get the cover, best first. A wide banner is never used. */
export const coverSources = (image: Candidate['image'], steamId: string | null, platform: string): string[] => {
  const folder = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steamId}`;
  const steam = steamId ? [`${folder}/library_600x900_2x.jpg`, `${folder}/library_600x900.jpg`] : [];
  if (!image || image.ratio > 1.2) return steam;
  const isBox = image.ratio <= 0.9 || SQUARE_BOXES.has(platform);
  return isBox ? [image.url, ...steam] : [...steam, image.url];
};

/** Null when there is no cover to be had; throws when there is one but it could not be downloaded. */
export const downloadCover = async (sources: string[]): Promise<Blob | null> => {
  let problem: unknown = null;
  for (const url of sources) {
    try {
      const response = await fetch(url);
      if (response.ok) return await prepareCover(await response.blob());
      if (response.status !== 404) problem = new Error(`The cover could not be downloaded (${response.status})`);
    } catch (e) {
      problem = e;
    }
  }
  if (problem) throw problem;
  return null;
};

/** PSVR games are listed on Wikidata under the console they run on. */
const consoleOf = (platform: string): string => ({ psvr: 'ps4', psvr2: 'ps5' })[platform] ?? platform;

export interface Match {
  title: string;
  page: string;
  covers: string[];
  genres: string[];
}

/**
 * Picks a game without asking, for games added in bulk. It would rather leave the cover out than
 * guess, because a missing cover is easier to notice and fix than a wrong one.
 */
export const findBestMatch = async (title: string, platform: string): Promise<Match | null> => {
  const key = titleKey(title);
  const candidates = (await searchGames(title)).filter((c) => similarTitles(c.title, title));
  const factsOf = async (c: Candidate): Promise<GameFacts> =>
    c.wikidataId ? getFacts(c.wikidataId) : NO_FACTS;
  const matchOf = (c: Candidate, facts: GameFacts): Match => ({
    title: c.title,
    page: c.page,
    covers: coverSources(c.image, facts.steamId, platform),
    genres: facts.genres,
  });

  const exact = candidates.filter((c) => titleKey(c.title) === key);
  let fallback: Match | null = null;
  for (const c of exact.slice(0, 4)) {
    const facts = await factsOf(c);
    if (facts.platforms.includes(consoleOf(platform))) return matchOf(c, facts);
    fallback ??= matchOf(c, facts);
  }
  if (fallback) return fallback;

  // A shortened name ("Uncharted 4") is fine if it fits one game, on the right platform.
  const longer = candidates.filter((c) => titleKey(c.title).startsWith(key));
  if (longer.length === 1) {
    const facts = await factsOf(longer[0]);
    if (facts.platforms.includes(consoleOf(platform))) return matchOf(longer[0], facts);
  }

  // Another edition: the genres and the description hold, the box art does not.
  let original = await followRedirect(title);
  const base = withoutEdition(title);
  if (!original && base !== title) {
    // "Dark Souls III The Fire Fades Edition": the longest name it starts with is the game itself.
    const [closest] = candidates
      .filter((c) => titleStartsWith(base, c.title))
      .sort((a, b) => titleKey(b.title).length - titleKey(a.title).length);
    const isWhole = closest && titleKey(closest.title) === titleKey(base);
    original = isWhole ? closest : ((await followRedirect(base)) ?? closest);
  }
  return original ? { ...matchOf(original, await factsOf(original)), title, covers: [] } : null;
};
