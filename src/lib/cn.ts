import { clsx, type ClassValue } from "clsx";

/**
 * Joins class names; when two classes set the same thing (`px-4` then
 * `px-6`, `text-sm` then `text-lg`), the later one wins.
 *
 * A small stand-in for `tailwind-merge`, which costs ~9 KB on every screen.
 * It knows the utilities this app uses; tests/unit/cn.test.ts checks it
 * gives the same answer as tailwind-merge for every class in src/.
 */
export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}

const SIDES = ["x", "y", "s", "e", "t", "r", "b", "l"];
const TEXT_SIZE = /^(xs|sm|base|lg|[2-9]?xl)$/;
const SHADOW_SIZE = /^(2xs|xs|sm|md|lg|[2-3]?xl|none|inner)$/;
const FONT_WEIGHT = /^(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/;
const BORDER_STYLE = /^(solid|dashed|dotted|double|hidden|none)$/;
const NUM = /^\d+(\.\d+)?$/;
const LENGTH = /^\[(\d|\.|-|calc|min\(|max\(|clamp|var\(--(spacing|text|size))|^\((length|number):/;
const DISPLAY = /^(block|inline-block|inline|flex|inline-flex|grid|inline-grid|hidden|contents|table|table-row|table-cell|flow-root|list-item)$/;
const POSITION = /^(static|fixed|absolute|relative|sticky)$/;
const SINGLE: Record<string, string> = {
  visible: "visibility", invisible: "visibility", collapse: "visibility",
  uppercase: "transform-case", lowercase: "transform-case", capitalize: "transform-case", "normal-case": "transform-case",
  italic: "font-style", "not-italic": "font-style",
  underline: "deco-line", "no-underline": "deco-line", "line-through": "deco-line", overline: "deco-line",
  truncate: "text-overflow", "text-ellipsis": "text-overflow", "text-clip": "text-overflow",
  "text-wrap": "text-wrap", "text-nowrap": "text-wrap", "text-balance": "text-wrap", "text-pretty": "text-wrap",
  grow: "grow", "grow-0": "grow", shrink: "shrink", "shrink-0": "shrink",
  "sr-only": "sr", "not-sr-only": "not-sr",
  "tabular-nums": "fvn-spacing", "proportional-nums": "fvn-spacing",
  isolate: "isolation", "isolation-auto": "isolation",
  transform: "transform", "transform-none": "transform",
  "pointer-events-none": "pointer-events", "pointer-events-auto": "pointer-events",
  antialiased: "smoothing", "subpixel-antialiased": "smoothing",
};

/** Which "thing" a utility sets, or null when unknown (unknown classes never clash). */
function group(u: string): string | null {
  if (DISPLAY.test(u)) return "display";
  if (POSITION.test(u)) return "position";
  if (SINGLE[u]) return SINGLE[u];
  const neg = u.startsWith("-") ? u.slice(1) : u;
  const dash = neg.indexOf("-");
  if (dash < 0) {
    if (neg === "border") return "border-w";
    if (neg === "rounded") return "rounded";
    if (neg === "shadow") return "shadow";
    if (neg === "ring") return "ring-w";
    if (neg === "outline") return "outline-style";
    if (neg === "transition") return "transition";
    if (neg === "blur" || neg === "grayscale" || neg === "invert" || neg === "sepia") return neg;
    return null;
  }
  const head = neg.slice(0, dash);
  const rest = neg.slice(dash + 1);
  switch (head) {
    case "p": case "m": case "px": case "py": case "ps": case "pe": case "pt": case "pr": case "pb": case "pl":
    case "mx": case "my": case "ms": case "me": case "mt": case "mr": case "mb": case "ml":
    case "w": case "h": case "size": case "z": case "order": case "opacity": case "leading": case "tracking":
    case "inset": case "top": case "right": case "bottom": case "left": case "start": case "end":
    case "gap": case "basis": case "cursor": case "select": case "whitespace": case "duration": case "ease":
    case "delay": case "animate": case "aspect": case "object": case "origin": case "fill": case "stroke":
    case "scale": case "rotate": case "line": case "list": case "appearance": case "resize":
    case "accent": case "caret": case "columns": case "touch": case "will": case "break": case "align":
      if (!rest.startsWith("[") && rest.includes("safe") && /^[pm]/.test(head)) return null;
      if (/^(inset|top|right|bottom|left|start|end)$/.test(head) && !/^([xy]-)?(\d|\[|\(|px$|auto$|full$)/.test(rest)) return null;
      if (head === "inset" || head === "gap" || head === "scale") {
        const sub = rest.match(/^([xy])-/);
        if (sub) return `${head}-${sub[1]}`;
      }
      if (head === "line" && rest.startsWith("clamp")) return "line-clamp";
      if (head === "line" && rest === "through") return "deco-line";
      if (head === "object") return /^(contain|cover|fill|none|scale-down)$/.test(rest) ? "object-fit" : "object-pos";
      return head;
    case "min": case "max": {
      const m = rest.match(/^([wh])-/);
      return m ? `${head}-${m[1]}` : null;
    }
    case "space": case "translate": case "overflow": case "overscroll": case "divide": {
      const m = rest.match(/^([xy])(-|$)/);
      if (head === "overflow" || head === "overscroll") return m ? `${head}-${m[1]}` : head;
      if (head === "divide") return m ? `divide-${m[1]}` : "divide-color";
      return m ? `${head}-${m[1]}` : head;
    }
    case "flex":
      if (/^(row|col)/.test(rest)) return "flex-dir";
      if (/^(wrap|nowrap)/.test(rest)) return "flex-wrap";
      return "flex";
    case "grow": case "shrink": return head;
    case "grid": {
      const m = rest.match(/^(cols|rows|flow)/);
      return m ? `grid-${m[1]}` : null;
    }
    case "col": case "row": return `${head}-${rest.split("-")[0]}`;
    case "auto": return rest.startsWith("cols") ? "auto-cols" : rest.startsWith("rows") ? "auto-rows" : null;
    case "items": case "self": return head;
    case "content": return rest === "none" || rest.startsWith("[") || rest.startsWith("(") ? "content" : "align-content";
    case "justify": return rest.startsWith("items") ? "justify-items" : rest.startsWith("self") ? "justify-self" : "justify";
    case "place": return `place-${rest.split("-")[0]}`;
    case "text":
      if (TEXT_SIZE.test(rest) || LENGTH.test(rest)) return "text-size";
      if (/^(left|center|right|justify|start|end)$/.test(rest)) return "text-align";
      return "text-color";
    case "font":
      if (FONT_WEIGHT.test(rest) || /^\[\d+\]$/.test(rest) || rest.startsWith("(number:")) return "font-weight";
      return "font-family";
    case "bg":
      if (/^(cover|contain|auto)$/.test(rest) || rest.startsWith("size-")) return "bg-size";
      if (/^(fixed|local|scroll)$/.test(rest)) return "bg-attach";
      if (/^(repeat|no-repeat)/.test(rest)) return "bg-repeat";
      if (/^(top|bottom|left|right|center)/.test(rest) || rest.startsWith("position-")) return "bg-pos";
      if (/^(none|linear|radial|conic|gradient|\[url|\(image:)/.test(rest)) return "bg-image";
      if (/^(clip|origin|blend)-/.test(rest)) return `bg-${rest.split("-")[0]}`;
      return "bg-color";
    case "border": {
      let side = "";
      let v = rest;
      const m = rest.match(/^(x|y|s|e|t|r|b|l)(-|$)/);
      if (m) {
        side = `-${m[1]}`;
        v = rest.slice(m[0].length);
      }
      if (v === "" || NUM.test(v) || LENGTH.test(v)) return `border-w${side}`;
      if (!side && BORDER_STYLE.test(v)) return "border-style";
      if (!side && (v === "collapse" || v === "separate")) return "border-collapse";
      return `border-color${side}`;
    }
    case "rounded": {
      const m = rest.match(/^(tl|tr|br|bl|ss|se|ee|es|t|r|b|l|s|e)(-|$)/);
      return m ? `rounded-${m[1]}` : "rounded";
    }
    case "shadow":
      return SHADOW_SIZE.test(rest) || /^\[(\d|inset)/.test(rest) || rest.startsWith("(") ? "shadow" : "shadow-color";
    case "ring":
      if (rest.startsWith("offset-")) return NUM.test(rest.slice(7)) ? "ring-offset-w" : "ring-offset-color";
      if (rest === "inset") return "ring-inset";
      return NUM.test(rest) || LENGTH.test(rest) ? "ring-w" : "ring-color";
    case "outline":
      if (rest.startsWith("offset-")) return "outline-offset";
      if (/^(none|hidden|dashed|dotted|double|solid)$/.test(rest)) return "outline-style";
      return NUM.test(rest) || LENGTH.test(rest) ? "outline-w" : "outline-color";
    case "transition":
      return "transition";
    case "decoration":
      return NUM.test(rest) || rest === "auto" || rest === "from-font" ? "deco-thickness" : /^(solid|double|dotted|dashed|wavy)$/.test(rest) ? "deco-style" : "deco-color";
    case "underline":
      return rest.startsWith("offset") ? "underline-offset" : null;
    case "pointer": return "pointer-events";
    case "blur": case "brightness": case "contrast": case "saturate": case "grayscale": case "invert": case "sepia": case "hue": return head;
    case "backdrop": return `backdrop-${rest.split("-")[0]}`;
    case "from": case "via": case "to": return `grad-${head}`;
    default:
      return null;
  }
}

/** Groups that a later class of this group also overrides. */
function overrides(g: string): string[] {
  const one = (base: string) => SIDES.map((s) => `${base}${s}`);
  switch (g) {
    case "p": return one("p");
    case "m": return one("m");
    case "px": return ["pl", "pr", "ps", "pe"];
    case "py": return ["pt", "pb"];
    case "mx": return ["ml", "mr", "ms", "me"];
    case "my": return ["mt", "mb"];
    case "size": return ["w", "h"];
    case "inset": return ["inset-x", "inset-y", "top", "right", "bottom", "left", "start", "end"];
    case "inset-x": return ["left", "right"];
    case "inset-y": return ["top", "bottom"];
    case "gap": return ["gap-x", "gap-y"];
    case "overflow": return ["overflow-x", "overflow-y"];
    case "overscroll": return ["overscroll-x", "overscroll-y"];
    case "border-w": return SIDES.map((s) => `border-w-${s}`);
    case "border-w-x": return ["border-w-l", "border-w-r"];
    case "border-w-y": return ["border-w-t", "border-w-b"];
    case "border-color": return SIDES.map((s) => `border-color-${s}`);
    case "border-color-x": return ["border-color-l", "border-color-r"];
    case "border-color-y": return ["border-color-t", "border-color-b"];
    case "rounded": return ["t", "r", "b", "l", "s", "e", "tl", "tr", "br", "bl", "ss", "se", "ee", "es"].map((s) => `rounded-${s}`);
    case "rounded-t": return ["rounded-tl", "rounded-tr"];
    case "rounded-b": return ["rounded-bl", "rounded-br"];
    case "rounded-l": return ["rounded-tl", "rounded-bl"];
    case "rounded-r": return ["rounded-tr", "rounded-br"];
    case "line-clamp": return ["display", "overflow"];
    case "sr": return ["p", ...one("p"), "m", ...one("m"), "w", "h", "size", "overflow", "overflow-x", "overflow-y", "whitespace", "position"];
    case "place-items": return ["items", "justify-items"];
    case "place-content": return ["content", "justify"];
    case "place-self": return ["self", "justify-self"];
    case "flex": return ["grow", "shrink", "basis"];
    default: return [];
  }
}

/** Splits `hover:md:!px-4` into its variants ("hover:md:"), important flag and utility. */
function split(cls: string): [string, string] {
  let depth = 0;
  let last = -1;
  for (let i = 0; i < cls.length; i++) {
    const c = cls[i];
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    else if (c === ":" && depth === 0) last = i;
  }
  let variants = cls.slice(0, last + 1);
  let u = cls.slice(last + 1);
  let important = "";
  if (u.startsWith("!")) {
    important = "!";
    u = u.slice(1);
  } else if (u.endsWith("!")) {
    important = "!";
    u = u.slice(0, -1);
  }
  // Order of variants doesn't matter (hover:focus: = focus:hover:), except arbitrary ones.
  if (variants && !variants.includes("[")) variants = variants.slice(0, -1).split(":").sort().join(":") + ":";
  return [variants + important, u];
}

function merge(classes: string) {
  const list = classes.split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const cls = list[i];
    const [prefix, u] = split(cls);
    const g = group(u);
    if (!g) {
      if (!out.includes(cls)) out.push(cls);
      continue;
    }
    const key = prefix + g;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const o of overrides(g)) seen.add(prefix + o);
    out.push(cls);
  }
  return out.reverse().join(" ");
}
