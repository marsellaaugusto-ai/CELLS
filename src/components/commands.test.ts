import { describe, expect, it } from 'vitest';
import { cellQuery, searchCommands, type Command } from './commands';

const cmd = (group: Command['group'], title: string, extra: Partial<Command> = {}): Command => ({ id: title, group, title, run: () => {}, ...extra });
const ALL = [
  cmd('Panel', 'Panel Gráficos', { keywords: 'lienzo charts' }),
  cmd('Acción', 'Nuevo lienzo'),
  cmd('Función', 'SUMA', { hint: 'número1; [número2]; …' }),
  cmd('Función', 'SUMAR.SI'),
  cmd('Función', 'BUSCARV', { hint: 'Busca en la primera columna' }),
  cmd('Ejemplo', 'Álgebra lineal II', { hint: 'Gauss paso a paso' }),
  cmd('Hoja', 'Hoja Gauss'),
];

describe('the command search', () => {
  it('without a query, shows all but the functions, actions first', () => {
    const r = searchCommands(ALL, '');
    expect(r.map((c) => c.group)).not.toContain('Función');
    expect(r[0].title).toBe('Nuevo lienzo');
  });

  it('puts the exact name first, whatever the length of its arguments', () => {
    const fns = [cmd('Función', 'PROMEDIOA'), cmd('Función', 'PROMEDIO(número1; [número2]; …)')];
    expect(searchCommands(fns, 'promedio')[0].title).toBe('PROMEDIO(número1; [número2]; …)');
  });

  it('finds by prefix, by word, by hint and keyword, accents aside', () => {
    expect(searchCommands(ALL, 'su').map((c) => c.title)).toEqual(['SUMA', 'SUMAR.SI']);
    expect(searchCommands(ALL, 'lienzo').map((c) => c.title)).toEqual(['Nuevo lienzo', 'Panel Gráficos']);
    expect(searchCommands(ALL, 'algebra').map((c) => c.title)).toEqual(['Álgebra lineal II']);
    expect(searchCommands(ALL, 'gauss').map((c) => c.title)).toEqual(['Hoja Gauss', 'Álgebra lineal II']);
    expect(searchCommands(ALL, 'busca columna').map((c) => c.title)).toEqual(['BUSCARV']);
    expect(searchCommands(ALL, 'zzz')).toEqual([]);
  });

  it('reads a cell to go to', () => {
    expect(cellQuery('b12')).toEqual({ key: 'B12' });
    expect(cellQuery("'Hoja 2'!$C$3")).toEqual({ sheet: 'Hoja 2', key: 'C3' });
    expect(cellQuery('suma')).toBeNull();
    expect(cellQuery('A0')).toBeNull();
  });
});
