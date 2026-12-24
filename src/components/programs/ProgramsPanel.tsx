import { useState } from 'react';
import { Card } from '../ui';
import { openSection } from '../fold';
import { Field } from '../canvas/Field';
import type { PanelProps } from '../Panels';
import { PROGRAM_TEMPLATES, programFrom } from '../../programs/templates';
import { freeName, programNameProblem, RUN_ANY, tidyName } from '../../programs/names';
import { analyze } from '../../programs/structure';
import { newId } from '../../model/types';
import type { Program } from '../../programs/types';

const THIS_PROGRAM = 'este-programa';

/** How a program is called from the sheet: =COLLATZ(n0), and its outputs by name. */
function usage(p: Program): { call: string; outputs: string[] } {
  const a = analyze(p);
  const args = a.inputs.map((n) => n.name).join('; ');
  return { call: `=${p.name}(${args})`, outputs: a.outputs.map((o) => o.name) };
}

/** Programas: the book's programs, new ones from examples, and how to use them in the sheet. */
export function ProgramsPanel(p: PanelProps) {
  const programs = p.wb.programs ?? [];
  const current = programs.find((x) => x.id === p.programId);
  const create = (t = PROGRAM_TEMPLATES[0]) => {
    const prog = programFrom(t, programs);
    p.edit({ type: 'program', id: prog.id, update: () => prog });
    p.setProgramId(prog.id);
    // What was just made: its name, how to use it in the sheet (not the list of examples).
    openSection('programas', THIS_PROGRAM);
  };
  return (
    <>
      <Card title="Programas del libro">
        {programs.length === 0 ? (
          <p className="hint">
            Todavía no hay programas. Un programa se arma con nodos y cables, y se usa en la hoja como una función: <code>=COLLATZ(A1)</code>.
          </p>
        ) : (
          <div className="pg-list">
            {programs.map((x) => (
              <button key={x.id} type="button" className="pg-list-item" aria-pressed={x.id === p.programId} onClick={() => p.setProgramId(x.id)}>
                <span className="mono">{x.name}</span>
                {x.about && <small>{x.about}</small>}
              </button>
            ))}
          </div>
        )}
      </Card>
      {current && <ThisProgram {...p} program={current} />}
      <Card title="Nuevo programa">
        <div className="pg-templates">
          {PROGRAM_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className="pg-template" onClick={() => create(t)}>
              <strong>{t.title}</strong>
              <small>{t.about}</small>
            </button>
          ))}
        </div>
      </Card>
      <Card title="Cómo funciona">
        <ul className="pg-help">
          <li>
            <b>Fórmula</b>: cualquier fórmula de la hoja. Sus variables (<code>n</code>, <code>x</code>, <code>z</code>) son sus entradas: conectalas con cables o, dentro de un marco, se leen por su nombre.
          </li>
          <li>
            <b>Iterar</b>: repite lo que tiene adentro. Cada vuelta, el cable que llega a «nuevo» pasa a ser el valor actual. Para por la condición, por tolerancia, al repetirse un estado (ciclo), por un error o al llegar al máximo, y dice cuál fue.
          </li>
          <li>
            <b>Para cada</b>: hace lo de adentro una vez por cada elemento de una lista o rango.
          </li>
          <li>
            En la hoja: <code>=NOMBRE(entradas)</code> da la primera salida; <code>=NOMBRE(entradas; "pasos")</code>, otra. <code>={RUN_ANY}("NOMBRE"; …)</code> elige el programa por su nombre.
          </li>
          <li>Al descargar un .xlsx, Excel ve los valores; al abrirlo de nuevo en Cells vuelven las fórmulas y los programas.</li>
        </ul>
      </Card>
    </>
  );
}

function ThisProgram(p: PanelProps & { program: Program }) {
  const { program } = p;
  const programs = p.wb.programs ?? [];
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameNote, setNameNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const change = (patch: Partial<Program>) => p.edit({ type: 'program', id: program.id, update: (cur) => (cur ? { ...cur, ...patch } : null) });
  const { call, outputs } = usage(program);
  const a = analyze(program);
  const write = () => {
    const samples = a.inputs.map((n) => n.sample.trim()).map((s) => (s.startsWith('=') ? s.slice(1) : /^[\d.,\-+eE]+$|^\{/.test(s) ? s : `"${s.replace(/"/g, '""')}"`));
    p.edit({ type: 'setCell', sheetId: p.sheet.id, key: p.activeKey, raw: `=${program.name}(${samples.join('; ')})` });
  };
  return (
    <Card id={THIS_PROGRAM} title="Este programa">
      <label className="pg-field">
        <span>Nombre (es el de la función)</span>
        <Field
          label="Nombre del programa"
          value={program.name}
          onSave={(v) => {
            const name = tidyName(v);
            const problem = programNameProblem(name, programs, program.id);
            setNameError(problem);
            setNameNote(!problem && name !== v.trim() ? `Se guardó como ${name}: en mayúsculas, sin espacios ni acentos.` : null);
            if (!problem) change({ name });
          }}
        />
      </label>
      {nameError && (
        <p className="pg-bad" role="alert">
          {nameError}. Queda {program.name}.
        </p>
      )}
      {nameNote && <p className="hint" role="status">{nameNote}</p>}
      <label className="pg-field">
        <span>Qué hace</span>
        <Field label="Qué hace el programa" mono={false} value={program.about ?? ''} onSave={(v) => change({ about: v.trim() || undefined })} />
      </label>
      <div className="pg-usage">
        <span>En la hoja:</span>
        <code>{call}</code>
        {outputs.length > 1 && (
          <span className="hint">
            da «{outputs[0]}»; para otra salida: {outputs.slice(1).map((o) => (
              <code key={o}>{`=${program.name}(…; "${o}")`}</code>
            ))}
          </span>
        )}
      </div>
      <div className="pg-actions">
        <button type="button" className="pill" onClick={write} title="Escribe la fórmula con los valores de prueba en la celda activa">
          Escribir en {p.activeKey}
        </button>
        <button
          type="button"
          className="pill"
          onClick={() => {
            const copy: Program = { ...structuredClone(program), id: newId(), name: freeName(program.name, programs) };
            p.edit({ type: 'program', id: copy.id, update: () => copy });
            p.setProgramId(copy.id);
            openSection('programas', THIS_PROGRAM);
          }}
        >
          Duplicar
        </button>
        <button
          type="button"
          className="pill danger"
          onClick={() => {
            if (!confirm) return setConfirm(true);
            p.edit({ type: 'program', id: program.id, update: () => null });
            p.setProgramId(null);
            setConfirm(false);
          }}
          onBlur={() => setConfirm(false)}
        >
          {confirm ? '¿Borrar? Clic de nuevo' : 'Borrar'}
        </button>
      </div>
    </Card>
  );
}
