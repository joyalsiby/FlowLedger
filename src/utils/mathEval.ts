export interface MathEvalResult {
  isValid: boolean;
  value: number;
  hasOperators: boolean;
  normalizedExpr: string;
}

/**
 * Deterministic recursive-descent arithmetic parser supporting +, -, *, /, and parentheses.
 * Never uses `eval` in the browser and safely handles incomplete expressions while typing.
 */
export function evaluateInlineMath(rawInput: string): MathEvalResult {
  const trimmed = rawInput.replace(/,/g, "").trim();
  if (!trimmed) {
    return { isValid: false, value: 0, hasOperators: false, normalizedExpr: "" };
  }

  // Only allow digits, decimal points, arithmetic operators, parentheses, and spaces
  if (!/^[0-9+\-*/().\s]+$/.test(trimmed)) {
    return { isValid: false, value: 0, hasOperators: false, normalizedExpr: trimmed };
  }

  const hasOperators = /[+\-*/()]/.test(trimmed.replace(/^-/, ""));

  try {
    const tokens = tokenize(trimmed);
    if (tokens.length === 0) {
      return { isValid: false, value: 0, hasOperators, normalizedExpr: trimmed };
    }
    let pos = 0;

    function parseExpression(): number {
      let left = parseTerm();
      while (pos < tokens.length && (tokens[pos] === "+" || tokens[pos] === "-")) {
        const op = tokens[pos++];
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm(): number {
      let left = parseFactor();
      while (pos < tokens.length && (tokens[pos] === "*" || tokens[pos] === "/")) {
        const op = tokens[pos++];
        const right = parseFactor();
        if (op === "/") {
          if (right === 0) throw new Error("Division by zero");
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    }

    function parseFactor(): number {
      if (pos >= tokens.length) throw new Error("Unexpected end");
      const tok = tokens[pos];
      if (tok === "+") {
        pos++;
        return parseFactor();
      }
      if (tok === "-") {
        pos++;
        return -parseFactor();
      }
      if (tok === "(") {
        pos++;
        const val = parseExpression();
        if (tokens[pos] === ")") pos++;
        return val;
      }
      pos++;
      const num = Number(tok);
      if (!Number.isFinite(num)) throw new Error("Invalid number");
      return num;
    }

    const result = parseExpression();
    if (pos < tokens.length || !Number.isFinite(result) || result < 0) {
      return { isValid: false, value: 0, hasOperators, normalizedExpr: trimmed };
    }

    const rounded = Math.round(result * 100) / 100;
    return {
      isValid: true,
      value: rounded,
      hasOperators,
      normalizedExpr: trimmed,
    };
  } catch {
    return { isValid: false, value: 0, hasOperators, normalizedExpr: trimmed };
  }
}

function tokenize(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ("+-*/()".includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      tokens.push(numStr);
      continue;
    }
    throw new Error(`Invalid character: ${ch}`);
  }
  return tokens;
}
