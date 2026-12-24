import { useEffect, useRef } from 'react';
import { loadKatex, texToHtml } from '../notation/katex';
import type { CardDetail as Detail } from '../equations/cardDetail';
import type { DagCell } from '../equations/dag';

// The detail of the account the diagram starts from, under the diagram: what it is, the equation
// and the same with numbers, what it reads, what reads it in the book and whether it holds.

export function CardDetail({ detail, onGo }: { detail: Detail; onGo(cell: DagCell): void }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let alive = true;
    void loadKatex().then((k) => {
      if (!alive || !box.current) return;
      box.current.querySelectorAll<HTMLElement>('[data-tex]').forEach((el) => (el.innerHTML = texToHtml(k, el.dataset.tex!, el.dataset.display === '1')));
    });
    return () => {
      alive = false;
    };
  }, [detail]);
  const d = detail;
  return (
    <details ref={box} className="eq-detail" open aria-label="Detalle de la cuenta">
      <summary>
        Detalle de la cuenta · <b>{d.title}</b> <span className="eq-detail-cell">{d.cell}</span>
        {d.holds !== null && <span className={`eq-detail-chip${d.holds ? '' : ' is-no'}`}>{d.holds ? 'verifica' : 'no verifica'}</span>}
        {d.error && <span className="eq-detail-chip is-no">{d.error}</span>}
      </summary>
      <div className="eq-detail-body">
        <section>
          <h4>La ecuación</h4>
          <div data-tex={d.tex} data-display="1" />
          <h4>Con los números</h4>
          <div data-tex={d.texNumbers} data-display="1" />
          <p className="eq-detail-res">
            Resultado: <b>{d.value}</b>
          </p>
        </section>
        <section>
          <h4>De qué depende</h4>
          {d.inputs.length ? (
            <ul>
              {d.inputs.map((x) => (
                <li key={x.id}>
                  <span data-tex={x.symbol} /> = <b>{x.value}</b> <span className="eq-detail-what">{x.what}</span>{' '}
                  {x.at ? <button type="button" className="link" onClick={() => onGo(x.at!)}>{x.cell}</button> : x.cell}
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">No usa otras celdas.</p>
          )}
          <h4>Qué la usa</h4>
          {d.usedBy.length ? (
            <p className="eq-detail-users">
              {d.usedBy.map((c) => (
                <button key={c.name} type="button" className="link" onClick={() => onGo(c.at)}>{c.name}</button>
              ))}
            </p>
          ) : (
            <p className="hint">Ninguna fórmula del libro usa esta celda.</p>
          )}
        </section>
      </div>
    </details>
  );
}
