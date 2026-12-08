/**
 * Calculator-style numeric entry for quote offsets / plan nudges.
 * Accepts plain numbers or expressions like `=600+20`, `10-2.5`, `*1.1`.
 */

/** Evaluate a simple + − * / expression (no parentheses nesting beyond one level). */
function evalSimpleExpr(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, "");
  if (!cleaned) return null;

  // Unary relative forms: +10, -5, *1.1, /2
  const unary = /^([+\-*/])(-?\d+(?:\.\d+)?)$/.exec(cleaned);
  if (unary) {
    const op = unary[1]!;
    const n = Number(unary[2]);
    if (!Number.isFinite(n)) return null;
    if (op === "+") return n;
    if (op === "-") return -n;
    if (op === "*") return n;
    if (op === "/") return n === 0 ? null : 1 / n;
  }

  // Tokenize into numbers and + - * /
  const tokens: Array<number | "+" | "-" | "*" | "/"> = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i]!;
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      // Leading or consecutive sign attaches to number
      if (
        tokens.length === 0 ||
        typeof tokens[tokens.length - 1] !== "number"
      ) {
        const m = /^[+\-]?\d+(?:\.\d+)?/.exec(cleaned.slice(i));
        if (!m) return null;
        tokens.push(Number(m[0]));
        i += m[0].length;
        continue;
      }
      tokens.push(ch);
      i += 1;
      continue;
    }
    const m = /^\d+(?:\.\d+)?/.exec(cleaned.slice(i));
    if (!m) return null;
    tokens.push(Number(m[0]));
    i += m[0].length;
  }

  if (tokens.length === 0) return null;

  // First pass: * /
  const mulDiv: Array<number | "+" | "-"> = [];
  let acc = tokens[0];
  if (typeof acc !== "number") return null;
  for (let t = 1; t < tokens.length; t += 2) {
    const op = tokens[t];
    const rhs = tokens[t + 1];
    if (
      (op !== "+" && op !== "-" && op !== "*" && op !== "/") ||
      typeof rhs !== "number"
    ) {
      return null;
    }
    if (op === "*" || op === "/") {
      if (op === "/" && rhs === 0) return null;
      acc = op === "*" ? acc * rhs : acc / rhs;
    } else {
      mulDiv.push(acc, op);
      acc = rhs;
    }
  }
  mulDiv.push(acc);

  // Second pass: + -
  let result = mulDiv[0];
  if (typeof result !== "number") return null;
  for (let t = 1; t < mulDiv.length; t += 2) {
    const op = mulDiv[t];
    const rhs = mulDiv[t + 1];
    if ((op !== "+" && op !== "-") || typeof rhs !== "number") return null;
    result = op === "+" ? result + rhs : result - rhs;
  }
  return Number.isFinite(result) ? result : null;
}

/**
 * Parse calculator-style input into a finite number.
 * Leading `=` is optional (Winner Flex–style). Returns null on invalid input.
 */
export function parseCalculatorExpression(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const body = trimmed.startsWith("=") ? trimmed.slice(1).trim() : trimmed;
  if (!body) return null;
  // Plain number fast-path
  if (/^[+\-]?\d+(?:\.\d+)?$/.test(body)) {
    const n = Number(body);
    return Number.isFinite(n) ? n : null;
  }
  return evalSimpleExpr(body);
}

/** Apply % and fixed offsets to a base unit/list price. */
export function applyPriceOffsets(
  base: number,
  offsetPct = 0,
  offsetFixed = 0,
): number {
  const pct = Number.isFinite(offsetPct) ? offsetPct : 0;
  const fixed = Number.isFinite(offsetFixed) ? offsetFixed : 0;
  const next = base * (1 + pct / 100) + fixed;
  return Number.isFinite(next) ? next : base;
}

/** Global % of subtotal + fixed, for Offer.additionalCostSales. */
export function computeGlobalOffsetAmount(
  subtotal: number,
  offsetPct = 0,
  offsetFixed = 0,
): number {
  const pct = Number.isFinite(offsetPct) ? offsetPct : 0;
  const fixed = Number.isFinite(offsetFixed) ? offsetFixed : 0;
  const amount = subtotal * (pct / 100) + fixed;
  return Number.isFinite(amount) ? amount : 0;
}
