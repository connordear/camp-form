// Every 15-digit number is far enough below 2^53 to count up from exactly.
const MAX_COUNTER_DIGITS = 15;

/**
 * Name for a duplicated site.
 * - Ends in a number ("Site 1"): the next number not already taken ("Site 2").
 *   Zero padding is kept ("Site 09" -> "Site 10", "Site 01" -> "Site 02").
 * - Ends in a single letter ("Site A"): the next letter not already taken
 *   ("Site B"), keeping its case ("Site a" -> "Site b").
 * - Otherwise, or when no later letter is free: "<name> (copy)", then
 *   "(copy 2)", "(copy 3)" if taken.
 * Names are compared ignoring case and surrounding spaces.
 */
export function duplicateSiteName(
  name: string,
  existingNames: string[],
): string {
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const isFree = (candidate: string) => !taken.has(candidate.toLowerCase());
  const trimmed = name.trim();

  const match = /^(.*?)(\d+)$/.exec(trimmed);
  // Past 2^53 adding 1 no longer changes a Number, so a longer number is
  // treated as part of the name and gets "(copy)" instead.
  if (match && match[2].length <= MAX_COUNTER_DIGITS) {
    const [, prefix, digits] = match;
    let n = Number(digits);
    let candidate: string;
    do {
      n += 1;
      candidate = `${prefix}${String(n).padStart(digits.length, "0")}`;
    } while (!isFree(candidate));
    return candidate;
  }

  // A lone letter at the end, set off by a space ("Site A", or just "A").
  const letter = /^(|.*\s)([A-Za-z])$/.exec(trimmed);
  if (letter) {
    const [, prefix, char] = letter;
    const last = char === char.toUpperCase() ? "Z" : "z";
    for (
      let code = char.charCodeAt(0) + 1;
      code <= last.charCodeAt(0);
      code++
    ) {
      const candidate = `${prefix}${String.fromCharCode(code)}`;
      if (isFree(candidate)) return candidate;
    }
  }

  let candidate = `${trimmed} (copy)`;
  for (let i = 2; !isFree(candidate); i++) {
    candidate = `${trimmed} (copy ${i})`;
  }
  return candidate;
}

/**
 * The short text on a site's map marker: its number ("Site 7" -> "7") or
 * letter ("Site A" -> "A"), or the first three letters of any other name
 * ("Lakeside" -> "Lak").
 */
export function siteMarkerLabel(name: string): string {
  const trimmed = name.trim();
  const number = /(\d+)\s*$/.exec(trimmed);
  if (number) return String(Number(number[1]));
  const letter = /\s([A-Za-z])$/.exec(trimmed);
  if (letter) return letter[1].toUpperCase();
  return trimmed.slice(0, 3);
}

/** A map coordinate as a percentage, clamped to 0..100 and rounded to 0.1. */
export function clampMapPercent(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}
