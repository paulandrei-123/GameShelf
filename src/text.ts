// Title matching. The point of the app is answering "do I already have this?", so a miss
// because of an accent, a hyphen, "III" instead of "3" or a small typo is the worst bug it can have.

const ROMAN: Record<string, string> = {
  i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
  xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16',
};
const FILLER = new Set(['the', 'a', 'an', 'of', 'and']);

const arabic = (word: string): string => ROMAN[word] ?? word;

const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`.™®©]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const keyWords = (text: string): string[] => {
  const all = words(text);
  const meaningful = all.filter((w) => !FILLER.has(w));
  return meaningful.length > 0 ? meaningful : all;
};

/** Two titles with the same key are the same game. */
export const titleKey = (title: string): string => keyWords(title).map(arabic).join('');

const EDITION =
  /[\s:,–—-]*\(?(?:\b(?:game of the year|goty|nintendo switch 2|day one|collector['’]?s|premium|gold|platinum|complete|definitive|ultimate|deluxe|special|limited|standard|legendary|enhanced|anniversary)\s+)?\b(?:edition|version|goty|game of the year|director['’]?s cut)\)?\s*$/i;

/** "Resident Evil 7 Gold Edition" -> "Resident Evil 7". Other titles come back unchanged. */
export const withoutEdition = (title: string): string => title.replace(EDITION, '') || title;

/** Compares whole words, so "Dark Souls III …" starts with "Dark Souls 3" but not with "Dark Soul". */
export const titleStartsWith = (title: string, start: string): boolean => {
  const all = keyWords(title).map(arabic);
  const first = keyWords(start).map(arabic);
  return first.length > 0 && first.every((w, i) => w === all[i]);
};

/** True when a and b are at most one insertion, deletion, substitution or swap apart. */
const oneEditApart = (a: string, b: string): boolean => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
};

const wordMatches = (typed: string, word: string): boolean =>
  word.startsWith(typed) ||
  arabic(word) === arabic(typed) ||
  (typed.length >= 5 && (oneEditApart(typed, word) || oneEditApart(typed, word.slice(0, typed.length))));

/** Search as you type: every typed word has to be found in the title, in any order. */
export const matchesQuery = (title: string, query: string): boolean => {
  const typed = keyWords(query);
  if (typed.length === 0) return true;
  const inTitle = words(title);
  if (typed.every((t) => inTitle.some((w) => wordMatches(t, w)))) return true;
  // "spider man" / "spiderman" / "Spider-Man"
  const compact = typed.join('');
  return compact.length >= 3 && keyWords(title).join('').includes(compact);
};

/** Looser than titleKey: also catches other editions ("Witcher 3" / "The Witcher 3: Complete Edition"). */
export const similarTitles = (a: string, b: string): boolean => {
  if (titleKey(a).length < 3 || titleKey(b).length < 3) return titleKey(a) === titleKey(b);
  if (matchesQuery(a, b) || matchesQuery(b, a)) return true;
  return false;
};

/** The opening of an article, in whole paragraphs: the second only when the first says little. */
export const shortIntro = (text: string): string => {
  const [first = '', second = ''] = text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const intro = first.length < 400 && second ? `${first}\n\n${second}` : first;
  if (intro.length <= 1000) return intro;
  const end = intro.lastIndexOf('. ', 1000);
  return end > 0 ? intro.slice(0, end + 1) : `${intro.slice(0, 999)}…`;
};

/** "The Last of Us" files under L. */
export const compareTitles = (a: string, b: string): number => {
  const strip = (t: string) => t.replace(/^(the|a|an)\s+/i, '');
  return strip(a).localeCompare(strip(b), undefined, { numeric: true, sensitivity: 'base' });
};
