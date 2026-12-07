import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { loadKatex, texToHtml } from '../notation/katex';

/**
 * A LaTeX formula drawn with KaTeX. Symbols written as \htmlData{sym=N}{…} report hover
 * (onSymbol(N), then onSymbol(null) on leaving) and right click (onSymbolMenu).
 */
export function MathTex({ tex, display = true, className, onSymbol, onSymbolMenu }: {
  tex: string;
  display?: boolean;
  className?: string;
  onSymbol?(index: number | null): void;
  onSymbolMenu?(index: number, x: number, y: number): void;
}) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadKatex().then((katex) => live && setHtml(texToHtml(katex, tex, display)));
    return () => {
      live = false;
    };
  }, [tex, display]);

  const symbolAt = (e: ReactMouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-sym]');
    return el ? Number(el.dataset.sym) : null;
  };
  return (
    <div
      className={className}
      // KaTeX output, built from the formula by our own writer (see notation/katex.ts).
      dangerouslySetInnerHTML={{ __html: html ?? '' }}
      onMouseOver={onSymbol && ((e) => onSymbol(symbolAt(e)))}
      onMouseLeave={onSymbol && (() => onSymbol(null))}
      onContextMenu={
        onSymbolMenu &&
        ((e) => {
          const i = symbolAt(e);
          if (i === null) return;
          e.preventDefault();
          onSymbolMenu(i, e.clientX, e.clientY);
        })
      }
    />
  );
}
