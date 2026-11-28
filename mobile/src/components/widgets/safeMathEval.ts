/**
 * Safe recursive-descent math expression evaluator for tutor `graph` visualizations.
 * Supports +, -, *, /, ^, parentheses, variable `x`, constants `pi`/`e`,
 * and standard functions (sin, cos, tan, sqrt, abs, ln, log, exp) without eval().
 */

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const ALLOWED_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'sqrt',
  'abs',
  'ln',
  'log',
  'exp',
]);

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.trim();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let end = i;
      while (end < s.length && /[0-9.]/.test(s[end])) {
        end += 1;
      }
      const num = Number(s.slice(i, end));
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'num', value: num });
      i = end;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let end = i;
      while (end < s.length && /[A-Za-z0-9_]/.test(s[end])) {
        end += 1;
      }
      tokens.push({ type: 'ident', value: s.slice(i, end).toLowerCase() });
      i = end;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    return null;
  }

  return tokens;
}

function insertImplicitMultiplication(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const prev = tokens[i - 1];
    const curr = tokens[i];
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !ALLOWED_FUNCTIONS.has(prev.value));
      const currStartsValue =
        curr.type === 'num' || curr.type === 'ident' || curr.type === 'lparen';
      if (prevEndsValue && currStartsValue) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(curr);
  }
  return out;
}

function applyFunction(name: string, arg: number): number {
  switch (name) {
    case 'sin':
      return Math.sin(arg);
    case 'cos':
      return Math.cos(arg);
    case 'tan':
      return Math.tan(arg);
    case 'sqrt':
      return arg < 0 ? Number.NaN : Math.sqrt(arg);
    case 'abs':
      return Math.abs(arg);
    case 'ln':
      return arg <= 0 ? Number.NaN : Math.log(arg);
    case 'log':
      return arg <= 0 ? Number.NaN : Math.log10(arg);
    case 'exp':
      return Math.exp(arg);
    default:
      return Number.NaN;
  }
}

export function compileSafeMathExpression(
  expression: string,
): ((x: number) => number | null) | null {
  const rawTokens = tokenize(expression);
  if (!rawTokens || rawTokens.length === 0) return null;
  const tokens = insertImplicitMultiplication(rawTokens);

  return (xVal: number): number | null => {
    let pos = 0;

    const peek = (): Token | undefined => tokens[pos];
    const consume = (): Token | undefined => tokens[pos++];

    const parseExpression = (): number => {
      let left = parseTerm();
      while (true) {
        const t = peek();
        if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
          consume();
          const right = parseTerm();
          left = t.value === '+' ? left + right : left - right;
        } else {
          break;
        }
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseUnary();
      while (true) {
        const t = peek();
        if (t?.type === 'op' && (t.value === '*' || t.value === '/')) {
          consume();
          const right = parseUnary();
          left = t.value === '*' ? left * right : left / right;
        } else {
          break;
        }
      }
      return left;
    };

    const parseUnary = (): number => {
      const t = peek();
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        consume();
        const val = parseUnary();
        return t.value === '-' ? -val : val;
      }
      return parsePower();
    };

    const parsePower = (): number => {
      const base = parsePrimary();
      const t = peek();
      if (t?.type === 'op' && t.value === '^') {
        consume();
        const exponent = parseUnary();
        return Math.pow(base, exponent);
      }
      return base;
    };

    const parsePrimary = (): number => {
      const t = consume();
      if (!t) return Number.NaN;

      if (t.type === 'num') {
        return t.value;
      }

      if (t.type === 'ident') {
        if (t.value === 'x') return xVal;
        if (t.value === 'pi') return Math.PI;
        if (t.value === 'e') return Math.E;
        if (ALLOWED_FUNCTIONS.has(t.value)) {
          const next = peek();
          if (next?.type === 'lparen') {
            consume();
            const arg = parseExpression();
            if (peek()?.type === 'rparen') {
              consume();
            } else {
              return Number.NaN;
            }
            return applyFunction(t.value, arg);
          }
          const arg = parseUnary();
          return applyFunction(t.value, arg);
        }
        return Number.NaN;
      }

      if (t.type === 'lparen') {
        const inner = parseExpression();
        if (peek()?.type === 'rparen') {
          consume();
          return inner;
        }
        return Number.NaN;
      }

      return Number.NaN;
    };

    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) {
      return null;
    }
    return result;
  };
}
