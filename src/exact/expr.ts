import { ExactError, add, div, mul, neg, parseRat, pow, sub, type Rat } from './rational';

// A small exact calculator for =EXACTO("…"): numbers (0,1 or 0.1 or 1/3), + − · / ^,
// parentheses and names given values ("x" → 1/3). Everything in rationals, nothing rounded.

type Tok = { k: 'num'; v: Rat } | { k: 'name'; v: string } | { k: 'op'; v: string };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    const num = /^\d+(?:[.,]\d*\(\d+\)|(?:[.,]\d+)?(?:[eE][-+]?\d+)?)/.exec(src.slice(i));
    if (num) {
      out.push({ k: 'num', v: parseRat(num[0])! });
      i += num[0].length;
      continue;
    }
    const name = /^[A-Za-zÀ-ÖØ-öø-ÿ_][A-Za-zÀ-ÖØ-öø-ÿ_0-9]*/.exec(src.slice(i));
    if (name) {
      out.push({ k: 'name', v: name[0].toLowerCase() });
      i += name[0].length;
      continue;
    }
    if ('+-−*·×/÷^()'.includes(ch)) {
      out.push({ k: 'op', v: ({ '−': '-', '·': '*', '×': '*', '÷': '/' } as Record<string, string>)[ch] ?? ch });
      i++;
      continue;
    }
    throw new ExactError(`No entiendo «${ch}» en «${src}»: se pueden usar números, + − · / ^, paréntesis y nombres.`);
  }
  return out;
}

/** Works out an expression exactly; `vars` gives each name its value. */
export function evalExact(src: string, vars: Map<string, Rat> = new Map()): Rat {
  const t = lex(src);
  let p = 0;
  const peek = () => t[p];
  const isOp = (v: string) => t[p]?.k === 'op' && t[p].v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExactError(`Falta «${v}» en «${src}».`);
    p++;
  };
  // sum := term (('+'|'-') term)*
  const sum = (): Rat => {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = t[p++].v;
      const b = term();
      a = op === '+' ? add(a, b) : sub(a, b);
    }
    return a;
  };
  // term := unary (('*'|'/'| implicit) unary)*   — 2x and 3(1+x) multiply
  const term = (): Rat => {
    let a = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = t[p++].v;
        const b = unary();
        a = op === '*' ? mul(a, b) : div(a, b);
      } else if (peek() && (peek().k === 'name' || peek().k === 'num' || isOp('('))) a = mul(a, unary());
      else return a;
    }
  };
  // unary := '-' unary | power   (so −2^2 = −4, as in math)
  const unary = (): Rat => {
    if (isOp('-')) { p++; return neg(unary()); }
    if (isOp('+')) { p++; return unary(); }
    return power();
  };
  // power := atom ('^' unary)?   right-associative
  const power = (): Rat => {
    const base = atom();
    if (isOp('^')) { p++; return pow(base, unary()); }
    return base;
  };
  const atom = (): Rat => {
    const tok = t[p++];
    if (!tok) throw new ExactError(`La expresión «${src}» termina antes de tiempo.`);
    if (tok.k === 'num') return tok.v;
    if (tok.k === 'name') {
      const v = vars.get(tok.v);
      if (!v) throw new ExactError(`«${tok.v}» no tiene valor: pasalo como EXACTO("…"; "${tok.v}"; valor).`);
      return v;
    }
    if (tok.v === '(') {
      const v = sum();
      expect(')');
      return v;
    }
    throw new ExactError(`Sobra «${tok.v}» en «${src}».`);
  };
  const v = sum();
  if (p < t.length) throw new ExactError(`Sobra «${(t[p] as { v: unknown }).v}» en «${src}».`);
  return v;
}
