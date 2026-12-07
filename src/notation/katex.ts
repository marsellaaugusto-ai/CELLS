import katexCss from 'katex/dist/katex.min.css?inline';

// KaTeX for the notation bar and the cell tips. Loaded on first use (it is large), with its
// stylesheet added once to the page. The diagram (FormulaDAG) adds the same stylesheet with
// the same marker, so whichever comes first adds it and the other one doesn't.

type Katex = typeof import('katex').default;
let loading: Promise<Katex> | null = null;

function ensureCss() {
  if (document.querySelector('[data-formula-dag-katex="true"]')) return;
  const style = document.createElement('style');
  style.textContent = katexCss;
  style.dataset.formulaDagKatex = 'true';
  document.head.appendChild(style);
}

export function loadKatex(): Promise<Katex> {
  if (!loading) {
    ensureCss();
    loading = import('katex').then((m) => m.default);
  }
  return loading;
}

/**
 * LaTeX → HTML. Only two HTML commands are allowed: \htmlData (to tie a symbol to its cells)
 * and \htmlClass with an "nt-" class (to mark a proposed name). A formula that KaTeX can't
 * write shows in red instead of throwing.
 */
export function texToHtml(katex: Katex, tex: string, display = true): string {
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false,
    strict: (code: string) => (code === 'htmlExtension' ? 'ignore' : 'warn'),
    trust: (ctx: { command: string; class?: string }) => ctx.command === '\\htmlData' || (ctx.command === '\\htmlClass' && !!ctx.class?.startsWith('nt-')),
  });
}
