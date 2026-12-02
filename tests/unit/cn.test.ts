import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { twMerge } from "tailwind-merge";
import { describe, expect, it } from "vitest";
import { cn } from "@/lib/cn";

/** Every word inside a string in src/ that looks like a Tailwind class. */
function classesInSrc() {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !p.endsWith("lib/cn.ts")) files.push(p);
    }
  };
  walk(join(__dirname, "../../src"));
  const out = new Set<string>();
  for (const f of files) {
    for (const m of readFileSync(f, "utf8").matchAll(/(["'`])((?:(?!\1).)*)\1/g)) {
      for (const w of m[2].split(/\s+/)) {
        if (/^[!a-z0-9@[\]&_>:().%/#*,=+-]+!?$/.test(w) && /[a-z]/.test(w) && w.includes("-") && !w.includes("//") && !w.startsWith("@/") && !w.endsWith(":") && !w.endsWith("-"))
          out.add(w);
      }
    }
  }
  return [...out];
}

describe("cn", () => {
  it("keeps the later class when two set the same thing", () => {
    expect(cn("px-4 py-2", "px-6")).toBe("py-2 px-6");
    expect(cn("text-sm text-text-2", "text-lg")).toBe("text-text-2 text-lg");
    expect(cn("text-sm text-text-2", "text-brand")).toBe("text-sm text-brand");
    expect(cn("p-4", "px-2")).toBe("p-4 px-2");
    expect(cn("px-2", "p-4")).toBe("p-4");
    expect(cn("border border-border", "border-2 border-brand")).toBe("border-2 border-brand");
    expect(cn("hover:bg-surface", "hover:bg-brand bg-red-500")).toBe("hover:bg-brand bg-red-500");
    expect(cn("h-12", false && "h-14", undefined, ["w-full"])).toBe("h-12 w-full");
  });

  it("matches tailwind-merge for every pair of classes used in the app", () => {
    const all = classesInSrc();
    expect(all.length).toBeGreaterThan(300);
    // Pairs only clash when their variants (hover:, md:, …) match: compare within those buckets.
    const bucket = new Map<string, string[]>();
    for (const c of all) {
      const i = c.lastIndexOf(":", c.indexOf("[") < 0 ? undefined : c.indexOf("["));
      const k = i < 0 ? "" : c.slice(0, i);
      bucket.set(k, [...(bucket.get(k) ?? []), c]);
    }
    const wrong: string[] = [];
    for (const list of bucket.values())
      for (const a of list)
        for (const b of list) {
          if (a === b) continue;
          const want = twMerge(a, b);
          const got = cn(a, b);
          if (got !== want) wrong.push(`cn("${a}", "${b}") = "${got}", expected "${want}"`);
        }
    expect(wrong.slice(0, 40)).toEqual([]);
  });

  it("matches tailwind-merge on whole class strings combined with overrides", () => {
    const all = classesInSrc();
    const samples = [
      "inline-flex items-center justify-center gap-2 rounded-[12px] font-semibold h-14 px-5 text-lg bg-brand text-brand-fg shadow-sm hover:bg-brand-hover",
      "flex min-h-12 items-center gap-2 rounded-[12px] border border-border-strong bg-surface px-3 py-1.5 text-left",
      "grid size-12 place-items-center rounded-[10px] text-text-2 hover:bg-surface-hover",
    ];
    const wrong: string[] = [];
    for (const s of samples)
      for (const o of all) if (cn(s, o) !== twMerge(s, o)) wrong.push(`+ "${o}": "${cn(s, o)}" vs "${twMerge(s, o)}"`);
    expect(wrong.slice(0, 40)).toEqual([]);
  });
});
