import { describe, expect, it } from "vitest";
import { blocksLabel, blocksMinutes, blocksOverlap, blocksSpan, mergeBlocks, parseBlocks, shiftsToBlocks } from "@/lib/blocks";

const shifts = [
  { id: "m", name: "Morning", startMin: 360, endMin: 720 },
  { id: "a", name: "Afternoon", startMin: 720, endMin: 1080 },
  { id: "e", name: "Evening", startMin: 1080, endMin: 1380 },
];
const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

describe("time blocks", () => {
  it("reads every form the database sends", () => {
    expect(parseBlocks("{[360,720),[1080,1380)}")).toEqual([[360, 720], [1080, 1380]]);
    expect(parseBlocks("[360,720)")).toEqual([[360, 720]]);
    expect(parseBlocks("{}")).toEqual([]);
    expect(parseBlocks("empty")).toEqual([]);
    expect(parseBlocks(null)).toEqual([]);
  });

  it("joins touching blocks and keeps gaps", () => {
    expect(mergeBlocks([[720, 1080], [360, 720]])).toEqual([[360, 1080]]);
    expect(mergeBlocks([[1080, 1380], [360, 720]])).toEqual([[360, 720], [1080, 1380]]);
  });

  it("Morning + Evening leaves the afternoon free", () => {
    const me = shiftsToBlocks(["m", "e"], shifts);
    expect(me).toEqual([[360, 720], [1080, 1380]]);
    expect(blocksOverlap(me, shiftsToBlocks(["a"], shifts))).toBe(false);
    expect(blocksOverlap(me, [[600, 660]])).toBe(true);
    expect(blocksOverlap(me, [[1300, 1400]])).toBe(true);
    expect(blocksMinutes(me)).toBe(660);
    expect(blocksSpan(me)).toEqual([360, 1380]);
  });

  it("names shifts, or shows hours for the owner's own timing", () => {
    expect(blocksLabel(["e", "m"], shiftsToBlocks(["e", "m"], shifts), shifts, hhmm)).toBe("Morning + Evening");
    expect(blocksLabel([], [[420, 660]], shifts, hhmm)).toBe("7:00 – 11:00");
    expect(blocksLabel([], [[420, 660], [1140, 1260]], shifts, hhmm)).toBe("7:00 – 11:00, 19:00 – 21:00");
  });
});
