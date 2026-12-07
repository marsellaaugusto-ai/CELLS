import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from './types';
import { checkExercise, matches, studentBlocks } from './exercise';
import { applyEdit } from '../state/workbook';
import { evaluateWorkbook } from '../engine/evaluate';
import { Book } from '../collab/book';

/** Area of a rectangle: data in B1, B2; the answers B3 (area) and B4 (double the area). */
function teacherBook(): { wb: Workbook; sheetId: string } {
  const wb = newWorkbook();
  const sheet = wb.sheets[0];
  sheet.cells = { B1: { raw: '3' }, B2: { raw: '4' }, B3: { raw: '=B1*B2' }, B4: { raw: '=2*B3' } };
  sheet.exercise = { on: false, answers: { B3: { solution: '', tol: 0.01, hint: 'base por altura' }, B4: { solution: '', tol: 0.01 } } };
  return { wb, sheetId: sheet.id };
}

describe('checking an answer', () => {
  it('numbers within the tolerance, text without case, empty or errors never', () => {
    expect(matches(12.1, 12, 0.01)).toBe(true);
    expect(matches(12.2, 12, 0.01)).toBe(false);
    expect(matches('12,05', 12, 0.01)).toBe(true);
    expect(matches(' Acero ', 'acero', 0)).toBe(true);
    expect(matches(null, 0, 0.01)).toBe(false);
    expect(matches({ error: '#DIV/0!' }, 0, 0.01)).toBe(false);
  });
});

describe('student mode', () => {
  it('empties the answers, keeps the solution apart, and gives it back', () => {
    const { wb, sheetId } = teacherBook();
    const on = applyEdit(wb, { type: 'exerciseMode', sheetId, on: true });
    expect(on.sheets[0].cells.B3.raw).toBe('');
    expect(on.sheets[0].exercise!.answers.B3.solution).toBe('=B1*B2');
    const off = applyEdit(on, { type: 'exerciseMode', sheetId, on: false });
    expect(off.sheets[0].cells.B3.raw).toBe('=B1*B2');
  });

  it('only the answer cells can be written', () => {
    const { wb, sheetId } = teacherBook();
    const on = applyEdit(wb, { type: 'exerciseMode', sheetId, on: true });
    expect(studentBlocks(on, { type: 'setCell', sheetId, key: 'B3', raw: '12' })).toBeNull();
    expect(studentBlocks(on, { type: 'setCell', sheetId, key: 'B1', raw: '5' })).toContain('respuesta');
    expect(studentBlocks(on, { type: 'clear', sheetId, rect: { r0: 0, c0: 0, r1: 99, c1: 25 } })).toContain('respuesta');
    expect(studentBlocks(on, { type: 'layout', sheetId, patch: { groups: [] } })).not.toBeNull();
    expect(studentBlocks(on, { type: 'exerciseMode', sheetId, on: false })).toBeNull();
    // With the teacher (student mode off), nothing is held back.
    expect(studentBlocks(wb, { type: 'setCell', sheetId, key: 'B1', raw: '5' })).toBeNull();
  });

  it("checks each answer by the teacher's solution, even when it depends on a wrong one", () => {
    const { wb, sheetId } = teacherBook();
    let s = applyEdit(wb, { type: 'exerciseMode', sheetId, on: true });
    const check = () => checkExercise(s, sheetId, evaluateWorkbook(s).values);
    expect(check()).toEqual({ cells: { B3: 'empty', B4: 'empty' }, right: 0, total: 2 });
    s = applyEdit(s, { type: 'setCell', sheetId, key: 'B3', raw: '=B1+B2' }); // wrong: 7
    s = applyEdit(s, { type: 'setCell', sheetId, key: 'B4', raw: '24' }); // right: 2·12
    expect(check()).toEqual({ cells: { B3: 'wrong', B4: 'right' }, right: 1, total: 2 });
    s = applyEdit(s, { type: 'setCell', sheetId, key: 'B3', raw: '12' });
    expect(check().right).toBe(2);
  });

  it('is kept in the shared document (saved and sent to others)', () => {
    const { wb, sheetId } = teacherBook();
    const book = Book.fromWorkbook(wb);
    book.edit({ type: 'exerciseMode', sheetId, on: true });
    const copy = new Book(book.encode());
    expect(copy.snapshot.sheets[0].exercise?.on).toBe(true);
    expect(copy.snapshot.sheets[0].exercise?.answers.B3.solution).toBe('=B1*B2');
  });
});
