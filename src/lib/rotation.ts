const ROTATING_COUNT = 5;
const MAX_FAMOUS = 12;

export function isoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${week}`;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Famous paintings always included; non-famous rotate deterministically per ISO week. */
export function selectWeeklyPaintings<T extends { id: number; isFamous: boolean }>(
  all: T[],
  artistId: number,
  date = new Date()
): T[] {
  const famous = all
    .filter((p) => p.isFamous)
    .sort((a, b) => a.id - b.id)
    .slice(0, MAX_FAMOUS);
  const rest = all.filter((p) => !p.isFamous);
  const seed = hashString(`${isoWeekKey(date)}:${artistId}`);
  const rotatingCount = Math.max(ROTATING_COUNT, 8 - famous.length);
  const scored = rest
    .map((p) => ({ p, score: hashString(`${seed}:${p.id}`) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, rotatingCount)
    .map((x) => x.p);
  return [...famous, ...scored];
}
