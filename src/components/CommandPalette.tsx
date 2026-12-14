import { useMemo, useRef, useState } from 'react';
import { useRestoreFocus } from './useRestoreFocus';
import { createPortal } from 'react-dom';
import { cellQuery, searchCommands, type Command } from './commands';

// Ctrl+K: a box to type in, and the commands that match (↑ ↓ to choose, Enter to run, Esc to
// close). `goToCell` turns a typed address (B12) into the first command.

export function CommandPalette({ commands, goToCell, onClose }: { commands: Command[]; goToCell(key: string, sheet?: string): Command | null; onClose(): void }) {
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useRestoreFocus(box);
  const found = useMemo(() => {
    const cellAt = cellQuery(query);
    const go = cellAt ? goToCell(cellAt.key, cellAt.sheet) : null;
    return [...(go ? [go] : []), ...searchCommands(commands, query)];
  }, [commands, query, goToCell]);
  const chosen = Math.min(pick, Math.max(0, found.length - 1));
  const run = (c: Command) => {
    onClose();
    c.run();
  };
  return createPortal(
    <div className="cmdk-back" onMouseDown={onClose}>
      <div ref={box} className="cmdk" role="dialog" aria-label="Buscar" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          className="cmdk-input"
          aria-label="Buscar acciones, funciones, ejemplos o una celda"
          placeholder="Buscar: una acción, una función, un ejemplo, una hoja o una celda (B12)…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPick(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              if (found.length) setPick((chosen + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
            } else if (e.key === 'Enter') {
              if (found[chosen]) run(found[chosen]);
            } else return;
            e.preventDefault();
          }}
        />
        <div className="cmdk-list" role="listbox" aria-label="Resultados">
          {found.length === 0 && <p className="cmdk-empty">Nada con «{query}».</p>}
          {found.map((c, i) => (
            <div
              key={`${c.group}:${c.id}`}
              role="option"
              aria-selected={i === chosen}
              className={`cmdk-item${i === chosen ? ' on' : ''}`}
              ref={i === chosen ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
              onMouseEnter={() => setPick(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                run(c);
              }}
            >
              <span className="cmdk-title">{c.title}</span>
              <span className="cmdk-group">{c.group}</span>
              {c.hint && <span className="cmdk-hint">{c.hint}</span>}
            </div>
          ))}
        </div>
        <div className="cmdk-keys">↑ ↓ elegir · Enter ejecutar · Esc cerrar</div>
      </div>
    </div>,
    document.body,
  );
}
