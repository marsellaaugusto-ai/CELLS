import { useState } from 'react';
import type { Workbook } from '../model/types';
import { TEMPLATE_GROUPS, TEMPLATES, type Template, type TemplateGroup } from '../templates';
import { fromTemplate, ownTemplates, removeTemplate, saveTemplate, type OwnTemplate } from '../templates/own';
import { notify } from './Notices';
import { Card, Toggle } from './ui';

// Archivo → Plantillas: books ready to fill (a budget, an invoice, a task list…) and the ones
// saved from this browser. Each opens as a new book; the template stays as it was.

interface Props {
  wb: Workbook;
  open(wb: Workbook): void;
}

export function TemplatesCard({ wb, open }: Props) {
  const [group, setGroup] = useState<TemplateGroup | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [own, setOwn] = useState<OwnTemplate[]>(ownTemplates);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [clear, setClear] = useState(false);

  const use = async (t: Template) => {
    setBusy(t.id);
    try {
      open(await t.build());
    } finally {
      setBusy(null);
    }
  };
  const save = () => {
    const n = name.trim() || wb.name;
    try {
      saveTemplate(wb, n, { clearNumbers: clear });
      setOwn(ownTemplates());
      setSaving(false);
      notify(`Plantilla «${n}» guardada en este navegador.`);
    } catch {
      notify('No hay lugar en este navegador para guardar la plantilla: borrá alguna que no uses.');
    }
  };
  const shown = TEMPLATES.filter((t) => !group || t.group === group);

  return (
    <Card title="Plantillas">
      <div className="row" role="radiogroup" aria-label="Tipo de plantilla">
        {[null, ...TEMPLATE_GROUPS].map((g) => (
          <button key={g ?? 'todas'} type="button" className="pill" aria-pressed={group === g} onClick={() => setGroup(g)}>
            {g ?? 'Todas'}
          </button>
        ))}
      </div>
      <ul className="tpl-list">
        {shown.map((t) => (
          <li key={t.id} className="tpl">
            <div className="tpl-text">
              <strong>{t.title}</strong>
              <span>{t.about}</span>
            </div>
            <button type="button" className="pill" disabled={busy !== null} aria-label={`Usar la plantilla ${t.title}`} onClick={() => void use(t)}>
              {busy === t.id ? 'Abriendo…' : 'Usar'}
            </button>
          </li>
        ))}
      </ul>

      <h4 className="tpl-sub">Mis plantillas</h4>
      {own.length ? (
        <ul className="tpl-list">
          {own.map((t) => (
            <li key={t.id} className="tpl">
              <div className="tpl-text">
                <strong>{t.name}</strong>
                <span>Guardada el {new Date(t.savedAt).toLocaleDateString('es-AR')}</span>
              </div>
              <button type="button" className="pill" aria-label={`Usar mi plantilla ${t.name}`} onClick={() => open(fromTemplate(t.wb))}>
                Usar
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Borrar la plantilla ${t.name}`}
                onClick={() => {
                  removeTemplate(t.id);
                  setOwn(ownTemplates());
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Guardá un libro como plantilla para empezar otros iguales.</p>
      )}
      {saving ? (
        <div className="tpl-save">
          <label htmlFor="tpl-name">Nombre de la plantilla</label>
          <input id="tpl-name" className="field" value={name} placeholder={wb.name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus />
          <Toggle on={clear} onChange={setClear}>
            Sin los números escritos (quedan títulos, fórmulas y formatos)
          </Toggle>
          <div className="row">
            <button type="button" className="pill" onClick={save}>
              Guardar plantilla
            </button>
            <button type="button" className="pill" onClick={() => setSaving(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="pill"
          onClick={() => {
            setName(wb.name);
            setSaving(true);
          }}
        >
          Guardar este libro como plantilla
        </button>
      )}
    </Card>
  );
}
