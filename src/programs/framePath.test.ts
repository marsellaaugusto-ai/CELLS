import { describe, expect, it } from 'vitest';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { ELEMENTO, graficoDeRecorrido, VUELTA } from '../vendor/motor-esquemas';
import { moveNode, moveNodes, updateNode } from './edit';
import { chartId, chartPlace, mapPath, setPath } from './framePath';
import { fromEngine, limits, toEngine, type EngineProgram } from './motorEditor';
import { programScene } from './motorScene';
import { runProgram } from './run';
import { sampleValues } from './sample';
import { analyze } from './structure';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import { isFrame, type FrameNode, type IterateNode, type Program } from './types';

const template = (id: string) => programFrom(PROGRAM_TEMPLATES.find((t) => t.id === id)!, []);
const run = (p: Program) => runProgram(p, sampleValues(analyze(p).inputs.map((n) => n.sample), EXTRA_FUNCTIONS), { functions: EXTRA_FUNCTIONS, trace: true });
const outer = (p: Program) => p.nodes.find((n): n is FrameNode => isFrame(n) && !n.parent)!;
const withChart = (p: Program, r = {}) => setPath(p, outer(p).id, r);

describe('the chart of a frame’s rounds', () => {
  it('is turned on, changed and taken away with its place; the same is no change', () => {
    const p = template('collatz'), f = outer(p).id;
    const on = setPath(p, f, {});
    expect(outer(on).path).toEqual({});
    expect(setPath(on, f, {})).toBe(on);
    expect(setPath(p, f, null)).toBe(p);
    const moved = { ...on, nodes: on.nodes.map((n) => (n.id === f ? { ...n, pathAt: { x: 5, y: 6 } } : n)) } as Program;
    const other = setPath(moved, f, { estado: 'n', contra: VUELTA, parejos: undefined });
    expect(outer(other)).toMatchObject({ path: { estado: 'n', contra: VUELTA }, pathAt: { x: 5, y: 6 } });
    expect('parejos' in outer(other).path!).toBe(false);
    expect(setPath(other, f, null)).toEqual(p);
  });

  it('every template with an outer frame draws it, in the engine’s scene', () => {
    const none: string[] = [];
    for (const t of PROGRAM_TEMPLATES) {
      let p = programFrom(t, []);
      for (const f of p.nodes.filter(isFrame)) p = setPath(p, f.id, {});
      const scene = programScene(p, run(p));
      for (const m of scene.marcos ?? []) {
        const inner = !!p.nodes.find((n) => n.id === m.id)!.parent;
        expect(!!m.recorrido, t.name).toBe(!inner);
        if (m.recorrido && !graficoDeRecorrido(m)) none.push(t.name);
      }
    }
    expect(none).toEqual([]);
  });

  it('an Iterar shows its final value too; the element goes against each result', () => {
    const p = withChart(template('collatz'));
    const g = graficoDeRecorrido(programScene(p, run(p)).marcos![0])!;
    expect(g.recorrido.xs).toHaveLength(run(p).frames.get(outer(p).id)!.steps + 1);
    const list = PROGRAM_TEMPLATES.map((t) => programFrom(t, [])).find((q) => outer(q)?.kind === 'each')!;
    const e = graficoDeRecorrido(programScene(withChart(list), run(list)).marcos!.find((m) => m.recorrido)!)!;
    expect(e.ejes!.variable).toBe(ELEMENTO);
    expect(e.recorrido.unir).toBe(false);
  });

  it('a state renamed is renamed in it, and one taken away goes', () => {
    let p = withChart(template('collatz'), { estado: 'n', contra: VUELTA });
    const f = outer(p).id;
    p = updateNode(p, f, { states: ['m'] } as Partial<IterateNode>);
    expect(outer(p).path).toEqual({ estado: 'm', contra: VUELTA });
    p = updateNode(p, f, { states: ['m', 'w'] } as Partial<IterateNode>);
    p = setPath(p, f, { estado: 'w:im', contra: 'm' });
    p = updateNode(p, f, { states: ['m'] } as Partial<IterateNode>);
    expect(outer(p).path).toEqual({ contra: 'm' });
    expect(mapPath({ estado: 'nodo', contra: ELEMENTO }, 'each', (s) => s)).toEqual({ contra: ELEMENTO });
  });

  it('moved by hand it is kept from its frame, and goes with it', () => {
    let p = withChart(template('collatz'));
    const f = outer(p), id = f.id;
    // not moved: the engine doesn't name it
    expect(outer(moveNodes(p, { [id]: { x: f.x + 10, y: f.y } })).pathAt).toBeUndefined();
    p = moveNodes(p, { [id]: { x: f.x, y: f.y }, [chartId(id)]: { x: f.x + 100, y: f.y + 600 } });
    expect(outer(p).pathAt).toEqual({ x: 100, y: 600 });
    const at = programScene(moveNode(p, id, 30, 20), null).posiciones![chartId(id)];
    expect(at).toEqual({ x: f.x + 130, y: f.y + 620 });
    expect(moveNodes(p, programScene(p, null).posiciones!)).toBe(p);
  });
});

describe('the chart in the engine’s editor', () => {
  it('goes and comes back in every template, with its place', () => {
    for (const t of PROGRAM_TEMPLATES) {
      let p = programFrom(t, []);
      for (const f of p.nodes.filter(isFrame)) p = setPath(p, f.id, f.kind === 'iterate' ? { estado: f.states[0], contra: VUELTA } : { contra: VUELTA });
      p = { ...p, nodes: p.nodes.map((n) => (isFrame(n) && !n.parent ? { ...n, pathAt: { x: 40, y: 700 } } : n)) };
      expect(limits(p), t.name).toEqual([]);
      expect(fromEngine(toEngine(p).program), t.name).toEqual(p);
    }
  });

  it('a state with another name there is translated, both ways', () => {
    let p = template('collatz');
    const f = outer(p).id;
    p = setPath(updateNode(p, f, { states: ['i'] } as Partial<IterateNode>), f, { estado: 'i:im', contra: 'i:re' });
    const { program: ep } = toEngine(p);
    expect(ep.marcos[0].recorrido).toEqual({ estado: 'i_2:im', contra: 'i_2:re' });
    expect(outer(fromEngine(ep)).path).toEqual({ estado: 'i:im', contra: 'i:re' });
  });

  it('a formula changed there doesn’t lose it; what is changed or moved there is saved', () => {
    let p = withChart(template('collatz'), { estado: 'n' });
    const f = outer(p);
    p = moveNodes(p, { [f.id]: f, [chartId(f.id)]: { x: f.x, y: f.y + 600 } });
    const { program: ep } = toEngine(p);
    const formula = p.nodes.find((n) => n.kind === 'value')!;
    const typed: EngineProgram = { ...ep, nodos: ep.nodos.map((n) => (n.id === formula.id ? { ...n, texto: n.texto.replace(/=.*/, '= 5') } : n)) };
    const back = fromEngine(typed);
    expect(back.nodes.find((n) => n.id === formula.id)).toMatchObject({ formula: '5' });
    expect(outer(back)).toMatchObject({ path: { estado: 'n' }, pathAt: { x: 0, y: 600 } });

    const away = fromEngine({ ...ep, marcos: ep.marcos.map((m) => ({ ...m, recorrido: undefined })) });
    expect('path' in outer(away) || 'pathAt' in outer(away)).toBe(false);
    // the frame moved there, and the chart left where it was
    const moved = fromEngine({ ...ep, posiciones: { ...ep.posiciones, [f.id]: { x: f.x + 50, y: f.y } } });
    expect(outer(moved)).toMatchObject({ x: f.x + 50, pathAt: { x: -50, y: 600 } });
    expect(chartPlace({}, f.id)).toBeUndefined();
  });
});
