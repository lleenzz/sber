import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';

interface RichMathTextProps {
  text: string;
  style?: StyleProp<TextStyle>;
  codeColor?: string;
  /** Use light foreground & translucent surfaces on dark user bubbles */
  inverted?: boolean;
}

const LATEX_SYMBOLS: Record<string, string> = {
  // Lowercase Greek
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  omicron: 'ο',
  pi: 'π',
  varpi: 'ϖ',
  rho: 'ρ',
  varrho: 'ϱ',
  sigma: 'σ',
  varsigma: 'ς',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',

  // Uppercase Greek
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Upsilon: 'Υ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',

  // Relations & operators
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  sim: '∼',
  equiv: '≡',
  propto: '∝',
  pm: '±',
  mp: '∓',
  cdot: '·',
  times: '×',
  div: '÷',
  ast: '∗',
  star: '⋆',
  circ: '°',
  degree: '°',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  mapsto: '↦',
  infty: '∞',
  sum: '∑',
  prod: '∏',
  int: '∫',
  oint: '∮',
  partial: '∂',
  nabla: '∇',
  forall: '∀',
  exists: '∃',
  nexists: '∄',
  in: '∈',
  notin: '∉',
  ni: '∋',
  subset: '⊂',
  subseteq: '⊆',
  supset: '⊃',
  supseteq: '⊇',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  varnothing: '∅',
  land: '∧',
  lor: '∨',
  lnot: '¬',
  angle: '∠',
  perp: '⊥',
  parallel: '∥',
  triangle: '△',
  dots: '…',
  ldots: '…',
  cdots: '⋯',
  sqrt: '√',
};

const TEXT_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'tg',
  'ctg',
  'arcsin',
  'arccos',
  'arctan',
  'arctg',
  'sinh',
  'cosh',
  'tanh',
  'ln',
  'log',
  'lg',
  'exp',
  'lim',
  'max',
  'min',
  'sup',
  'inf',
  'mod',
  'gcd',
  'det',
  'dim',
]);

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};

const SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\[,;:! ]/g, ' '],
  [/<=/g, '≤'],
  [/>=/g, '≥'],
  [/!=/g, '≠'],
  [/->/g, '→'],
  [/\^2(?![0-9a-zA-Z])/g, '²'],
  [/\^3(?![0-9a-zA-Z])/g, '³'],
  [/\^n(?![0-9a-zA-Z])/g, 'ⁿ'],
];

/**
 * Formats a math/text string into readable Unicode math symbols (used in SVG labels, tables, etc.).
 */
export function formatMathString(input: string): string {
  let out = input.replace(
    /\\([a-zA-Z]+)/g,
    (match: string, name: string) => LATEX_SYMBOLS[name] ?? match,
  );
  for (const [pattern, replacement] of SYMBOL_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Math AST & Recursive Parser
// ---------------------------------------------------------------------------

type MathNode =
  | { kind: 'text'; value: string }
  | { kind: 'frac'; num: MathNode[]; den: MathNode[] }
  | { kind: 'sqrt'; index?: MathNode[]; body: MathNode[] }
  | { kind: 'script'; base: MathNode; sub?: MathNode[]; sup?: MathNode[] }
  | { kind: 'group'; children: MathNode[] }
  | { kind: 'accent'; accent: 'vec' | 'bar'; body: MathNode[] };

interface ParseCursor {
  src: string;
  pos: number;
}

function skipSpaces(c: ParseCursor) {
  while (c.pos < c.src.length && /\s/.test(c.src[c.pos])) {
    c.pos += 1;
  }
}

function readBracedGroup(c: ParseCursor): string | null {
  skipSpaces(c);
  if (c.pos >= c.src.length || c.src[c.pos] !== '{') return null;
  c.pos += 1;
  let depth = 1;
  const start = c.pos;
  while (c.pos < c.src.length && depth > 0) {
    const ch = c.src[c.pos];
    if (ch === '\\' && c.pos + 1 < c.src.length) {
      c.pos += 2;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    if (depth > 0) c.pos += 1;
  }
  const inner = c.src.slice(start, c.pos);
  if (c.pos < c.src.length && c.src[c.pos] === '}') {
    c.pos += 1;
  }
  return inner;
}

function readParenGroup(c: ParseCursor): string | null {
  if (c.pos >= c.src.length || c.src[c.pos] !== '(') return null;
  c.pos += 1;
  let depth = 1;
  const start = c.pos;
  while (c.pos < c.src.length && depth > 0) {
    const ch = c.src[c.pos];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    if (depth > 0) c.pos += 1;
  }
  const inner = c.src.slice(start, c.pos);
  if (c.pos < c.src.length && c.src[c.pos] === ')') {
    c.pos += 1;
  }
  return inner;
}

function readBracketGroup(c: ParseCursor): string | null {
  skipSpaces(c);
  if (c.pos >= c.src.length || c.src[c.pos] !== '[') return null;
  c.pos += 1;
  let depth = 1;
  const start = c.pos;
  while (c.pos < c.src.length && depth > 0) {
    const ch = c.src[c.pos];
    if (ch === '[') depth += 1;
    else if (ch === ']') depth -= 1;
    if (depth > 0) c.pos += 1;
  }
  const inner = c.src.slice(start, c.pos);
  if (c.pos < c.src.length && c.src[c.pos] === ']') {
    c.pos += 1;
  }
  return inner;
}

function readScriptArgument(c: ParseCursor): MathNode[] {
  skipSpaces(c);
  if (c.pos >= c.src.length) return [];
  if (c.src[c.pos] === '{') {
    const inner = readBracedGroup(c) ?? '';
    return parseMathNodes(inner);
  }
  if (c.src[c.pos] === '\\') {
    const atom = parseAtom(c);
    return atom ? [atom] : [];
  }
  // Read e.g. `-1` or single character
  if (c.src[c.pos] === '-' && c.pos + 1 < c.src.length && /\d/.test(c.src[c.pos + 1])) {
    let end = c.pos + 2;
    while (end < c.src.length && /\d/.test(c.src[end])) end += 1;
    const val = c.src.slice(c.pos, end);
    c.pos = end;
    return [{ kind: 'text', value: val }];
  }
  const ch = c.src[c.pos];
  c.pos += 1;
  return [{ kind: 'text', value: ch }];
}

function parseAtom(c: ParseCursor): MathNode | null {
  if (c.pos >= c.src.length) return null;
  const ch = c.src[c.pos];

  // Whitespace collapsed to single space
  if (/\s/.test(ch)) {
    while (c.pos < c.src.length && /\s/.test(c.src[c.pos])) {
      c.pos += 1;
    }
    return { kind: 'text', value: ' ' };
  }

  // Braced group
  if (ch === '{') {
    const inner = readBracedGroup(c) ?? '';
    return { kind: 'group', children: parseMathNodes(inner) };
  }

  // Unicode √(...) root template
  if (ch === '√') {
    c.pos += 1;
    if (c.pos < c.src.length && c.src[c.pos] === '(') {
      const inner = readParenGroup(c) ?? '';
      return { kind: 'sqrt', body: parseMathNodes(inner) };
    }
    if (c.pos < c.src.length && c.src[c.pos] === '{') {
      const inner = readBracedGroup(c) ?? '';
      return { kind: 'sqrt', body: parseMathNodes(inner) };
    }
    return { kind: 'text', value: '√' };
  }

  // LaTeX commands
  if (ch === '\\') {
    c.pos += 1;
    if (c.pos >= c.src.length) return { kind: 'text', value: '\\' };

    const next = c.src[c.pos];
    // Escaped punctuation or spacing \, \; \: \! \{ \} \%
    if (!/[a-zA-Z]/.test(next)) {
      c.pos += 1;
      if (next === ',' || next === ';' || next === ':' || next === ' ') {
        return { kind: 'text', value: ' ' };
      }
      if (next === '!') return null;
      return { kind: 'text', value: next };
    }

    const cmdStart = c.pos;
    while (c.pos < c.src.length && /[a-zA-Z]/.test(c.src[c.pos])) {
      c.pos += 1;
    }
    const cmd = c.src.slice(cmdStart, c.pos);

    if (cmd === 'left' || cmd === 'right') {
      skipSpaces(c);
      if (c.pos < c.src.length && c.src[c.pos] === '.') {
        c.pos += 1;
        return null;
      }
      return null;
    }

    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
      const numRaw = readBracedGroup(c);
      const denRaw = readBracedGroup(c);
      if (numRaw !== null && denRaw !== null) {
        return {
          kind: 'frac',
          num: parseMathNodes(numRaw),
          den: parseMathNodes(denRaw),
        };
      }
      return { kind: 'text', value: `\\${cmd}` };
    }

    if (cmd === 'sqrt') {
      const optIndex = readBracketGroup(c);
      const bodyRaw = readBracedGroup(c);
      if (bodyRaw !== null) {
        return {
          kind: 'sqrt',
          index: optIndex !== null ? parseMathNodes(optIndex) : undefined,
          body: parseMathNodes(bodyRaw),
        };
      }
      return { kind: 'text', value: '√' };
    }

    if (cmd === 'vec' || cmd === 'overline' || cmd === 'bar') {
      const bodyRaw = readBracedGroup(c);
      if (bodyRaw !== null) {
        return {
          kind: 'accent',
          accent: cmd === 'vec' ? 'vec' : 'bar',
          body: parseMathNodes(bodyRaw),
        };
      }
      return { kind: 'text', value: '' };
    }

    if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf' || cmd === 'mathit' || cmd === 'operatorname') {
      const bodyRaw = readBracedGroup(c);
      if (bodyRaw !== null) {
        return { kind: 'group', children: parseMathNodes(bodyRaw) };
      }
      return { kind: 'text', value: '' };
    }

    if (LATEX_SYMBOLS[cmd]) {
      return { kind: 'text', value: LATEX_SYMBOLS[cmd] };
    }

    if (TEXT_FUNCTIONS.has(cmd)) {
      return { kind: 'text', value: cmd };
    }

    return { kind: 'text', value: cmd };
  }

  // Multi-char operators
  if (c.src.startsWith('<=', c.pos)) {
    c.pos += 2;
    return { kind: 'text', value: '≤' };
  }
  if (c.src.startsWith('>=', c.pos)) {
    c.pos += 2;
    return { kind: 'text', value: '≥' };
  }
  if (c.src.startsWith('!=', c.pos)) {
    c.pos += 2;
    return { kind: 'text', value: '≠' };
  }
  if (c.src.startsWith('->', c.pos)) {
    c.pos += 2;
    return { kind: 'text', value: '→' };
  }

  // Single character
  c.pos += 1;
  return { kind: 'text', value: ch };
}

function parseMathNodes(expr: string): MathNode[] {
  const c: ParseCursor = { src: expr, pos: 0 };
  const nodes: MathNode[] = [];

  while (c.pos < c.src.length) {
    const ch = c.src[c.pos];
    if (ch === '_' || ch === '^') {
      // Attach to previous node if available, otherwise empty base
      const prev = nodes.length > 0 ? nodes[nodes.length - 1] : null;
      let target: Extract<MathNode, { kind: 'script' }>;
      if (prev && prev.kind === 'script') {
        target = prev;
      } else if (prev && prev.kind === 'text' && prev.value.length > 1 && prev.value.trim().length > 0) {
        // Split trailing single char/token if prev is a multi-char text like "2x" -> "2" + script("x")
        // Keep numbers intact if like "10^3"
        const trailingNumberMatch = prev.value.match(/^(.*?)(\d+|[a-zA-Zα-ωΑ-Ω])$/);
        if (trailingNumberMatch && trailingNumberMatch[1].length > 0) {
          prev.value = trailingNumberMatch[1];
          target = {
            kind: 'script',
            base: { kind: 'text', value: trailingNumberMatch[2] },
          };
          nodes.push(target);
        } else {
          nodes.pop();
          target = { kind: 'script', base: prev };
          nodes.push(target);
        }
      } else if (prev && !(prev.kind === 'text' && prev.value === ' ')) {
        nodes.pop();
        target = { kind: 'script', base: prev };
        nodes.push(target);
      } else {
        target = { kind: 'script', base: { kind: 'text', value: '' } };
        nodes.push(target);
      }

      if (ch === '_') {
        c.pos += 1;
        target.sub = readScriptArgument(c);
      } else {
        c.pos += 1;
        target.sup = readScriptArgument(c);
      }
      continue;
    }

    const atom = parseAtom(c);
    if (!atom) continue;

    // Merge consecutive text nodes for clean kerning
    const last = nodes[nodes.length - 1];
    if (atom.kind === 'text' && last && last.kind === 'text') {
      if (atom.value === ' ' && last.value.endsWith(' ')) continue;
      last.value += atom.value;
    } else {
      nodes.push(atom);
    }
  }

  return nodes;
}

function hasStructuralMath(nodes: MathNode[]): boolean {
  for (const n of nodes) {
    if (n.kind === 'frac' || n.kind === 'sqrt' || n.kind === 'accent') {
      return true;
    }
    if (n.kind === 'group' && hasStructuralMath(n.children)) {
      return true;
    }
    if (n.kind === 'script') {
      if (n.sub && n.sup) return true;
      if (n.sub && (hasStructuralMath(n.sub) || !canRenderUnicodeScript(n.sub, 'sub'))) {
        return true;
      }
      if (n.sup && (hasStructuralMath(n.sup) || !canRenderUnicodeScript(n.sup, 'sup'))) {
        return true;
      }
      if (hasStructuralMath([n.base])) return true;
    }
  }
  return false;
}

function flattenSimpleNodes(nodes: MathNode[]): string {
  return nodes
    .map(n => {
      if (n.kind === 'text') return n.value;
      if (n.kind === 'group') return flattenSimpleNodes(n.children);
      if (n.kind === 'script') {
        const baseStr = flattenSimpleNodes([n.base]);
        const subStr = n.sub ? toUnicodeScript(flattenSimpleNodes(n.sub), 'sub') ?? '' : '';
        const supStr = n.sup ? toUnicodeScript(flattenSimpleNodes(n.sup), 'sup') ?? '' : '';
        return `${baseStr}${subStr}${supStr}`;
      }
      return '';
    })
    .join('');
}

function toUnicodeScript(raw: string, mode: 'sub' | 'sup'): string | null {
  const map = mode === 'sup' ? SUPERSCRIPT_MAP : SUBSCRIPT_MAP;
  let out = '';
  for (const ch of raw.trim()) {
    if (ch === ' ') continue;
    const mapped = map[ch];
    if (!mapped) return null;
    out += mapped;
  }
  return out;
}

function canRenderUnicodeScript(nodes: MathNode[], mode: 'sub' | 'sup'): boolean {
  for (const n of nodes) {
    if (n.kind !== 'text') return false;
    if (toUnicodeScript(n.value, mode) === null) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Document Segment Tokenizer (blocks, inline math, inline code, plain text)
// ---------------------------------------------------------------------------

type DocSegment =
  | { kind: 'blockMath'; content: string }
  | { kind: 'inlineMath'; content: string }
  | { kind: 'code'; content: string }
  | { kind: 'text'; content: string };

const DELIM_REGEX =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|`[^`\n]+`|\$(?!\s*\d+(?:[.,]\d+)?(?:\s|$))[^\n$]+?\$)/g;

/**
 * Inside plain text (outside $...$), extract inline un-delimited math fragments
 * like \frac{a}{b}, \sqrt{x}, √(...), v_0, x^2, x^{n+1}, \alpha, etc.
 */
function splitPlainTextWithInlineMath(text: string): Array<{ isMath: boolean; value: string }> {
  const result: Array<{ isMath: boolean; value: string }> = [];
  // Match LaTeX structural commands, √(...), explicit braced scripts, or simple single-letter scripts like v_0, x^2
  const inlineExprRegex =
    /(\\(?:d?frac|tfrac)\{[^}]*\}\{[^}]*\}|\\sqrt(?:\[[^\]]*\])?\{[^}]*\}|\\(?:vec|overline|bar)\{[^}]*\}|√\([^)]*\)|[a-zA-Zα-ωΑ-Ω0-9)]\^\{[^}]+\}|[a-zA-Zα-ωΑ-Ω]\^[-+]?[0-9a-zA-Z]|[a-zA-Zα-ωΑ-Ω]_\{[^}]+\}|[a-zA-Zα-ωΑ-Ω]_[0-9ijkmnxy](?![a-zA-Z0-9_]))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = inlineExprRegex.exec(text)) !== null) {
    const matched = match[0];
    // Avoid turning snake_case identifiers like user_1 into subscript math
    const isSubscriptMatch =
      !matched.startsWith('\\') &&
      !matched.startsWith('√') &&
      matched.includes('_') &&
      !matched.includes('^');
    if (
      isSubscriptMatch &&
      match.index > 0 &&
      /[a-zA-Z0-9_]/.test(text[match.index - 1])
    ) {
      continue;
    }

    if (match.index > lastIndex) {
      result.push({ isMath: false, value: text.slice(lastIndex, match.index) });
    }
    result.push({ isMath: true, value: matched });
    lastIndex = match.index + matched.length;
  }
  if (lastIndex < text.length) {
    result.push({ isMath: false, value: text.slice(lastIndex) });
  }
  return result;
}

function tokenizeDocument(input: string): DocSegment[] {
  const segments: DocSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  DELIM_REGEX.lastIndex = 0;

  while ((match = DELIM_REGEX.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', content: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ kind: 'blockMath', content: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({ kind: 'blockMath', content: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ kind: 'inlineMath', content: token.slice(2, -2).trim() });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segments.push({ kind: 'inlineMath', content: token.slice(1, -1).trim() });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ kind: 'code', content: token.slice(1, -1) });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', content: input.slice(lastIndex) });
  }

  return segments;
}

// ---------------------------------------------------------------------------
// Native Visual Math Nodes Renderer
// ---------------------------------------------------------------------------

interface MathRenderTheme {
  textColor: ColorValue;
  fontSize: number;
  lineHeight: number;
  fontFamily?: string;
}

function MathNodesView({
  nodes,
  theme,
  depth = 0,
}: {
  nodes: MathNode[];
  theme: MathRenderTheme;
  depth?: number;
}) {
  const scale = depth === 0 ? 1 : depth === 1 ? 0.85 : 0.76;
  const fs = Math.max(10, Math.round(theme.fontSize * scale * 10) / 10);
  const lh = Math.max(13, Math.round(fs * 1.32));

  return (
    <View style={styles.mathInlineRow}>
      {nodes.map((node, idx) => {
        if (node.kind === 'text') {
          return (
            <Text
              key={idx}
              style={{
                color: theme.textColor,
                fontSize: fs,
                lineHeight: lh,
                fontWeight: '600',
                fontFamily: theme.fontFamily,
              }}
            >
              {node.value}
            </Text>
          );
        }

        if (node.kind === 'group') {
          return (
            <MathNodesView
              key={idx}
              nodes={node.children}
              theme={theme}
              depth={depth}
            />
          );
        }

        if (node.kind === 'frac') {
          return (
            <View key={idx} style={styles.fracBox}>
              <View style={styles.fracPart}>
                <MathNodesView
                  nodes={node.num}
                  theme={theme}
                  depth={Math.min(depth + 1, 2)}
                />
              </View>
              <View
                style={[styles.fracBar, { backgroundColor: theme.textColor }]}
              />
              <View style={styles.fracPart}>
                <MathNodesView
                  nodes={node.den}
                  theme={theme}
                  depth={Math.min(depth + 1, 2)}
                />
              </View>
            </View>
          );
        }

        if (node.kind === 'sqrt') {
          return (
            <View key={idx} style={styles.sqrtRow}>
              {node.index && node.index.length > 0 ? (
                <View style={styles.sqrtIndexWrap}>
                  <MathNodesView
                    nodes={node.index}
                    theme={theme}
                    depth={2}
                  />
                </View>
              ) : null}
              <Text
                style={[
                  styles.sqrtSign,
                  {
                    color: theme.textColor,
                    fontSize: Math.round(fs * 1.24),
                    lineHeight: Math.round(fs * 1.32),
                  },
                ]}
              >
                √
              </Text>
              <View
                style={[
                  styles.sqrtBody,
                  { borderTopColor: theme.textColor },
                ]}
              >
                <MathNodesView
                  nodes={node.body}
                  theme={theme}
                  depth={depth}
                />
              </View>
            </View>
          );
        }

        if (node.kind === 'accent') {
          return (
            <View key={idx} style={styles.accentBox}>
              {node.accent === 'vec' ? (
                <Text
                  style={[
                    styles.vecArrow,
                    { color: theme.textColor, fontSize: Math.max(9, fs * 0.65) },
                  ]}
                >
                  →
                </Text>
              ) : (
                <View
                  style={[
                    styles.overBar,
                    { backgroundColor: theme.textColor },
                  ]}
                />
              )}
              <MathNodesView nodes={node.body} theme={theme} depth={depth} />
            </View>
          );
        }

        // node.kind === 'script'
        const simpleSup =
          node.sup && !hasStructuralMath(node.sup) && canRenderUnicodeScript(node.sup, 'sup')
            ? toUnicodeScript(flattenSimpleNodes(node.sup), 'sup')
            : null;
        const simpleSub =
          node.sub && !hasStructuralMath(node.sub) && canRenderUnicodeScript(node.sub, 'sub')
            ? toUnicodeScript(flattenSimpleNodes(node.sub), 'sub')
            : null;

        if (simpleSup !== null && !node.sub) {
          return (
            <View key={idx} style={styles.mathInlineRow}>
              <MathNodesView nodes={[node.base]} theme={theme} depth={depth} />
              <Text
                style={{
                  color: theme.textColor,
                  fontSize: fs,
                  lineHeight: lh,
                  fontWeight: '600',
                }}
              >
                {simpleSup}
              </Text>
            </View>
          );
        }

        if (simpleSub !== null && !node.sup) {
          return (
            <View key={idx} style={styles.mathInlineRow}>
              <MathNodesView nodes={[node.base]} theme={theme} depth={depth} />
              <Text
                style={{
                  color: theme.textColor,
                  fontSize: fs,
                  lineHeight: lh,
                  fontWeight: '600',
                }}
              >
                {simpleSub}
              </Text>
            </View>
          );
        }

        return (
          <View key={idx} style={styles.scriptRow}>
            <MathNodesView nodes={[node.base]} theme={theme} depth={depth} />
            <View style={styles.scriptStack}>
              {node.sup ? (
                <View style={styles.supOffset}>
                  <MathNodesView
                    nodes={node.sup}
                    theme={theme}
                    depth={Math.min(depth + 1, 2)}
                  />
                </View>
              ) : null}
              {node.sub ? (
                <View style={styles.subOffset}>
                  <MathNodesView
                    nodes={node.sub}
                    theme={theme}
                    depth={Math.min(depth + 1, 2)}
                  />
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Paragraph Line Splitting & Rendering
// ---------------------------------------------------------------------------

type InlineRun =
  | { kind: 'plain'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'inlineMath'; raw: string; nodes: MathNode[]; structural: boolean };

function splitSegmentsIntoLines(segments: DocSegment[]): Array<
  | { type: 'blockMath'; content: string }
  | { type: 'line'; runs: InlineRun[] }
> {
  const blocks: Array<
    { type: 'blockMath'; content: string } | { type: 'line'; runs: InlineRun[] }
  > = [];

  let currentRuns: InlineRun[] = [];
  const flushLine = () => {
    blocks.push({ type: 'line', runs: currentRuns });
    currentRuns = [];
  };

  for (const seg of segments) {
    if (seg.kind === 'blockMath') {
      if (currentRuns.length > 0) {
        flushLine();
      }
      blocks.push({ type: 'blockMath', content: seg.content });
      continue;
    }

    if (seg.kind === 'code') {
      currentRuns.push({ kind: 'code', text: seg.content });
      continue;
    }

    if (seg.kind === 'inlineMath') {
      const nodes = parseMathNodes(seg.content);
      currentRuns.push({
        kind: 'inlineMath',
        raw: seg.content,
        nodes,
        structural: hasStructuralMath(nodes),
      });
      continue;
    }

    // seg.kind === 'text' -> split by newline first, then detect un-delimited inline math
    const lines = seg.content.split('\n');
    lines.forEach((lineStr, lineIdx) => {
      if (lineIdx > 0) {
        flushLine();
      }
      if (!lineStr) return;
      const parts = splitPlainTextWithInlineMath(lineStr);
      for (const p of parts) {
        if (p.isMath) {
          const nodes = parseMathNodes(p.value);
          currentRuns.push({
            kind: 'inlineMath',
            raw: p.value,
            nodes,
            structural: hasStructuralMath(nodes),
          });
        } else {
          currentRuns.push({ kind: 'plain', text: formatMathString(p.value) });
        }
      }
    });
  }

  if (currentRuns.length > 0) {
    flushLine();
  }

  return blocks;
}

export function RichMathText({
  text,
  style,
  codeColor = colors.primary,
  inverted = false,
}: RichMathTextProps) {
  const flatStyle = StyleSheet.flatten(style);
  const baseTextColor: ColorValue =
    flatStyle?.color ?? (inverted ? colors.onPrimary : colors.textPrimary);
  const baseFontSize = flatStyle?.fontSize ?? 15;
  const baseLineHeight = flatStyle?.lineHeight ?? Math.round(baseFontSize * 1.47);

  const inlineCodeBg = inverted ? 'rgba(255, 255, 255, 0.16)' : colors.elevated;
  const inlineCodeTextColor = inverted ? colors.onPrimary : codeColor;
  const blockBg = inverted ? 'rgba(255, 255, 255, 0.12)' : colors.surfaceSubtle;
  const blockBorder = inverted ? 'rgba(255, 255, 255, 0.24)' : colors.border;

  const mathTheme: MathRenderTheme = {
    textColor: baseTextColor,
    fontSize: baseFontSize,
    lineHeight: baseLineHeight,
  };

  const segments = tokenizeDocument(text);
  const parsedBlocks = splitSegmentsIntoLines(segments);

  if (parsedBlocks.length === 0) {
    return <Text style={[styles.base, { color: baseTextColor }, style]}>{text}</Text>;
  }

  return (
    <View style={styles.rootCol}>
      {parsedBlocks.map((block, bIdx) => {
        if (block.type === 'blockMath') {
          const nodes = parseMathNodes(block.content);
          return (
            <View
              key={`bm_${bIdx}`}
              style={[
                styles.blockMathCard,
                { backgroundColor: blockBg, borderColor: blockBorder },
              ]}
            >
              <MathNodesView
                nodes={nodes}
                theme={{
                  textColor: baseTextColor,
                  fontSize: baseFontSize + 1,
                  lineHeight: baseLineHeight + 2,
                }}
              />
            </View>
          );
        }

        if (block.runs.length === 0) {
          return <View key={`empty_${bIdx}`} style={styles.emptyLineSpacer} />;
        }

        const lineHasStructuralMath = block.runs.some(
          run => run.kind === 'inlineMath' && run.structural,
        );

        // Fast pure-Text path when line has no fractions/roots/stacked scripts
        if (!lineHasStructuralMath) {
          return (
            <Text
              key={`line_${bIdx}`}
              style={[styles.base, { color: baseTextColor }, style]}
            >
              {block.runs.map((run, rIdx) => {
                if (run.kind === 'plain') {
                  return <Text key={rIdx}>{run.text}</Text>;
                }
                if (run.kind === 'code') {
                  return (
                    <Text
                      key={rIdx}
                      style={[
                        styles.inlineCode,
                        {
                          color: inlineCodeTextColor,
                          backgroundColor: inlineCodeBg,
                        },
                      ]}
                    >
                      {` ${run.text} `}
                    </Text>
                  );
                }
                // Simple inline math
                return (
                  <Text
                    key={rIdx}
                    style={[
                      styles.inlineMathText,
                      {
                        color: inlineCodeTextColor,
                        backgroundColor: inlineCodeBg,
                      },
                    ]}
                  >
                    {` ${flattenSimpleNodes(run.nodes)} `}
                  </Text>
                );
              })}
            </Text>
          );
        }

        // Structural flex-wrap row so fractions & roots sit inline and prose wraps around them
        return (
          <View key={`row_${bIdx}`} style={styles.structuralLine}>
            {block.runs.map((run, rIdx) => {
              if (run.kind === 'code') {
                return (
                  <View
                    key={rIdx}
                    style={[
                      styles.inlineChipWrap,
                      { backgroundColor: inlineCodeBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.inlineCode,
                        { color: inlineCodeTextColor, backgroundColor: 'transparent' },
                      ]}
                    >
                      {run.text}
                    </Text>
                  </View>
                );
              }

              if (run.kind === 'inlineMath') {
                if (!run.structural) {
                  return (
                    <View
                      key={rIdx}
                      style={[
                        styles.inlineChipWrap,
                        { backgroundColor: inlineCodeBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.inlineMathText,
                          { color: inlineCodeTextColor, backgroundColor: 'transparent' },
                        ]}
                      >
                        {flattenSimpleNodes(run.nodes)}
                      </Text>
                    </View>
                  );
                }

                return (
                  <View
                    key={rIdx}
                    style={[
                      styles.inlineMathBox,
                      { backgroundColor: inlineCodeBg },
                    ]}
                  >
                    <MathNodesView
                      nodes={run.nodes}
                      theme={{
                        ...mathTheme,
                        textColor: baseTextColor,
                      }}
                    />
                  </View>
                );
              }

              // Split plain text by words so text wraps naturally beside inline fractions/roots
              const wordTokens = run.text.split(/(\s+)/);
              return wordTokens.map((word, wIdx) => {
                if (!word) return null;
                if (/^\s+$/.test(word)) {
                  return (
                    <Text
                      key={`${rIdx}_${wIdx}`}
                      style={[styles.base, { color: baseTextColor }, style]}
                    >
                      {' '}
                    </Text>
                  );
                }
                return (
                  <Text
                    key={`${rIdx}_${wIdx}`}
                    style={[styles.base, { color: baseTextColor }, style]}
                  >
                    {word}
                  </Text>
                );
              });
            })}
          </View>
        );
      })}
    </View>
  );
}

const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  rootCol: {
    gap: 4,
    flexShrink: 1,
  },
  base: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  emptyLineSpacer: {
    height: 6,
  },
  inlineCode: {
    fontFamily: monoFont,
    fontSize: 13.5,
    fontWeight: '600',
  },
  inlineMathText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  inlineChipWrap: {
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginHorizontal: 1,
  },
  inlineMathBox: {
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginHorizontal: 2,
    marginVertical: 1,
  },
  structuralLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 3,
  },
  blockMathCard: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    marginVertical: spacing.xs,
  },
  mathInlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  fracBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    marginHorizontal: 2,
  },
  fracPart: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  fracBar: {
    width: '100%',
    minWidth: 14,
    height: 1.3,
    marginVertical: 2,
  },
  sqrtRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginHorizontal: 2,
  },
  sqrtIndexWrap: {
    marginRight: -2,
    marginBottom: 8,
  },
  sqrtSign: {
    fontWeight: '700',
    marginRight: 1,
  },
  sqrtBody: {
    borderTopWidth: 1.3,
    paddingTop: 1,
    paddingHorizontal: 3,
  },
  accentBox: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  vecArrow: {
    lineHeight: 10,
    fontWeight: '700',
    marginBottom: -3,
  },
  overBar: {
    width: '100%',
    height: 1.2,
    marginBottom: 1,
  },
  scriptRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scriptStack: {
    flexDirection: 'column',
    justifyContent: 'space-between',
    marginLeft: 1,
  },
  supOffset: {
    marginBottom: 3,
  },
  subOffset: {
    marginTop: 3,
  },
});
