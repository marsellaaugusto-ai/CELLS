import { useState } from 'react';
import { rectLabel, type Rect } from '../model/address';
import type { Sheet } from '../model/types';
import type { Edit } from '../state/workbook';
import { notify } from './Notices';
import { makeGroup, renameGroup, ungroup } from './groupOps';
import { Card } from './ui';

// Compartir → Grupos: protect a block of cells from accidental changes (it keeps calculating), and
// the list of the sheet's groups, each to edit, select, rename or undo.

export function GroupsCard({ sheet, rect, edit, openGroup, setOpenGroup, selectRect }: {
  sheet: Sheet;
  rect: Rect;
  edit(e: Edit): void;
  openGroup: string | null;
  setOpenGroup(id: string | null): void;
  selectRect(r: Rect): void;
}) {
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const groups = sheet.layout?.groups ?? [];
  return (
    <Card title="Grupos">
      <p>
        Un grupo protege un bloque de celdas de cambios sin querer: sigue calculando igual, pero para cambiarlo hay que abrirlo
        (doble clic sobre él → Editar grupo). Sirve para entregar una hoja a alumnos o a quien no la armó.
      </p>
      <div className="row">
        <input className="field" placeholder="Nombre (opcional)" aria-label="Nombre del grupo" value={name} onChange={(e) => setName(e.target.value)} />
        <button
          type="button"
          className="pill"
          onClick={() => {
            const why = makeGroup(sheet, rect, edit, name);
            if (why) notify(why);
            else setName('');
          }}
        >
          Agrupar {rectLabel(rect)}
        </button>
      </div>
      {!groups.length && <p className="muted">Esta hoja no tiene grupos.</p>}
      <div className="list">
        {groups.map((g) => (
          <div key={g.id} className="list-item group-item" aria-current={g.id === openGroup}>
            {renaming?.id === g.id ? (
              <input
                className="field"
                aria-label="Nuevo nombre del grupo"
                autoFocus
                value={renaming.text}
                onChange={(e) => setRenaming({ id: g.id, text: e.target.value })}
                onBlur={() => {
                  renameGroup(sheet, g.id, renaming.text, edit);
                  setRenaming(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <button type="button" className="name" title="Seleccionar el grupo" onClick={() => selectRect(g.rect)}>
                {g.name} <span className="muted">· {rectLabel(g.rect)}</span>
              </button>
            )}
            {g.id === openGroup ? (
              <button type="button" className="pill" onClick={() => setOpenGroup(null)}>
                Cerrar
              </button>
            ) : (
              <button
                type="button"
                className="pill"
                onClick={() => {
                  selectRect(g.rect);
                  setOpenGroup(g.id);
                }}
              >
                Editar
              </button>
            )}
            <button type="button" className="icon-btn" aria-label={`Cambiar el nombre de ${g.name}`} title="Nombre" onClick={() => setRenaming({ id: g.id, text: g.name })}>
              ✎
            </button>
            <button type="button" className="icon-btn" aria-label={`Desagrupar ${g.name}`} title="Desagrupar (las celdas quedan como están)" onClick={() => ungroup(sheet, g.id, edit)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}
