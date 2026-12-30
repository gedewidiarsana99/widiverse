/** Text helpers for the public search: splitting, escaping and spelling correction. */

/** Too common to search on their own (dropped when other words remain). */
const STOP = new Set(["di", "ke", "dari", "dan", "yang", "untuk", "pada", "dengan", "atau", "the", "a", "an", "of", "to", "in", "and", "for"]);

export function searchWords(q: string, max = 8) {
  const all = [...new Set(q.toLowerCase().normalize("NFC").split(/[^\p{L}\p{N}+#.-]+/u).map((w) => w.replace(/^[.-]+|[.-]+$/g, "")).filter(Boolean))];
  const useful = all.filter((w) => !STOP.has(w));
  return (useful.length ? useful : all).slice(0, max);
}

/** ILIKE "contains" pattern with the wildcards in the input escaped. */
export const likePattern = (w: string) => `%${w.replace(/[\\%_]/g, "\\$&")}%`;

/** Edit distance counting a swap of neighbours as one mistake; stops early above `max`. */
export function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

/** Replaces misspelled words with the closest known word; null when nothing changes. */
export function correctWords(words: string[], vocabulary: string[]) {
  let changed = false;
  const out = words.map((w) => {
    // Short words and numbers have too many neighbours to guess.
    if (w.length < 4 || /^\d+$/.test(w) || vocabulary.some((v) => v.includes(w))) return w;
    const max = w.length >= 8 ? 2 : 1;
    let best = w;
    let bestD = max + 1;
    for (const v of vocabulary) {
      const d = editDistance(w, v, max);
      if (d < bestD) { best = v; bestD = d; }
    }
    if (bestD <= max) changed = true;
    return best;
  });
  return changed ? out : null;
}
