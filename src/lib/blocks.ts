/**
 * Time blocks: the hours a student books in a day, in minutes from midnight,
 * half-open [from, to). One block for a normal shift; several for
 * "Morning + Evening"; any hours the owner chooses.
 */

export type Block = [number, number];

/** Reads what the database sends: "{[360,720),[1080,1380)}", "[360,720)", "{}" or "empty". */
export function parseBlocks(v: unknown): Block[] {
  const out: Block[] = [];
  for (const m of String(v ?? "").matchAll(/[[(](\d+),(\d+)[)\]]/g)) out.push([Number(m[1]), Number(m[2])]);
  return mergeBlocks(out);
}

/** Sorted, with touching or overlapping blocks joined (6–12 + 12–6 = 6–6). */
export function mergeBlocks(blocks: Block[]): Block[] {
  const sorted = blocks.filter(([a, b]) => b > a).map(([a, b]) => [a, b] as Block).sort((x, y) => x[0] - y[0]);
  const out: Block[] = [];
  for (const b of sorted) {
    const last = out.at(-1);
    if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]);
    else out.push([b[0], b[1]]);
  }
  return out;
}

export function blocksOverlap(a: Block[], b: Block[]): boolean {
  return a.some(([a1, a2]) => b.some(([b1, b2]) => a1 < b2 && b1 < a2));
}

export function blocksMinutes(blocks: Block[]): number {
  return mergeBlocks(blocks).reduce((n, [a, b]) => n + (b - a), 0);
}

/** First start to last end, for places that only need the overall span. */
export function blocksSpan(blocks: Block[]): Block {
  return blocks.length ? [Math.min(...blocks.map((b) => b[0])), Math.max(...blocks.map((b) => b[1]))] : [0, 0];
}

export function shiftsToBlocks(ids: string[], shifts: { id: string; startMin: number; endMin: number }[]): Block[] {
  return mergeBlocks(shifts.filter((s) => ids.includes(s.id)).map((s) => [s.startMin, s.endMin] as Block));
}

/**
 * "Morning + Evening" when the blocks are shifts, otherwise the hours
 * ("7 am – 11 am, 6 pm – 9 pm") using the given time formatter.
 */
export function blocksLabel(
  shiftIds: string[],
  blocks: Block[],
  shifts: { id: string; name: string; startMin: number }[],
  fmt: (min: number) => string,
): string {
  const named = shifts.filter((s) => shiftIds.includes(s.id)).sort((a, b) => a.startMin - b.startMin);
  if (named.length > 0 && named.length === shiftIds.length) return named.map((s) => s.name).join(" + ");
  return blocks.map(([a, b]) => `${fmt(a)} – ${fmt(b)}`).join(", ");
}
