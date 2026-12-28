// Finding a stop by its name, its number or a line that calls there. Pure functions, no page code.

/** Lower case, no accents, split into words. An apostrophe separates them. */
const split = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** The names write "Sant." for every saint. */
const SAINTS = new Set(['santa', 'santo']);

/** What a line can be asked for by: "8 BIS" as "8bis", "27-35" also by either half. */
function codes(line) {
  const parts = split(line);
  return line.includes('-') ? [parts.join('-'), ...parts] : [parts.join('')];
}

/** Everything each stop can be found by, in the order results without a better claim are listed. */
export function indexStops(stops, describe) {
  return Object.entries(stops)
    .map(([id, [name]]) => {
      const { lines, towards, ending = [] } = describe(id);
      return {
        id, name, lines, towards, ending,
        // "D'Alcontres" is found by "alcontres" and by "dalcontres".
        words: [...split(name), ...split(name.replace(/['’]/g, ''))],
        calls: [...lines, ...ending].flatMap(codes), // a line that ends here calls here too
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'it', { numeric: true }) || Number(a.id) - Number(b.id));
}

/** How well one typed word fits a stop: the lower the better, null if not at all. */
function rank(stop, word) {
  if (stop.id === word) return 0;
  if (stop.calls.includes(word)) return 1;
  if (/^\d+$/.test(word) && stop.id.startsWith(word)) return 2;
  const at = stop.words.findIndex((own) => own.startsWith(word) || (own === 'sant' && SAINTS.has(word)));
  if (at < 0) return null;
  return at === 0 ? 3 : 4;
}

/** The typed words, with "8 bis" and "27-35" put back together where they name a line. */
function typed(query, lines) {
  const words = split(query);
  for (let i = 0; i + 1 < words.length; i += 1) {
    const [first, second] = [words[i], words[i + 1]];
    const line = [`${first}-${second}`, /^[a-z]/.test(second) ? first + second : ''].find((code) => lines.has(code));
    if (line) words.splice(i, 2, line);
  }
  return words;
}

/** The stops that fit every typed word, best first. */
export function findStops(index, query) {
  const asked = typed(query, new Set(index.flatMap((stop) => stop.calls)));
  if (!asked.length) return [];
  const found = [];
  for (const stop of index) {
    let score = 0;
    const fits = asked.every((word) => {
      const one = rank(stop, word);
      score += one;
      return one !== null;
    });
    if (fits) found.push({ score, stop });
  }
  return found.sort((a, b) => a.score - b.score).map(({ stop }) => stop);
}
