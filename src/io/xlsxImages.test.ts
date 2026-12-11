import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { moveImages, type SheetImage } from '../model/images';
import { applyStructure } from '../model/structure';
import { readXlsx, writeXlsx } from './xlsx';

// A 2×2 red PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwyBNCMDABP4A/2a6eNsAAAAAElFTkSuQmCC';
const image = (over: Partial<SheetImage> = {}): SheetImage => ({ id: 'i1', src: PNG, at: { r: 3, c: 2 }, dx: 10, dy: 4, w: 320, h: 200, title: 'Ventas', from: { kind: 'chart', id: 'c1' }, ...over });

describe('images on the sheet', () => {
  it('go to Excel and come back at their cell with their size', async () => {
    const wb = newWorkbook();
    wb.sheets[0].layout = { images: [image()] };
    wb.sheets[0].cells.A1 = { raw: '1' };
    const buf = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const { wb: back, report } = await readXlsx(buf, 'img.xlsx');
    const imgs = back.sheets[0].layout?.images ?? [];
    expect(imgs).toHaveLength(1);
    expect(imgs[0].at).toEqual({ r: 3, c: 2 });
    expect(imgs[0].w).toBe(320);
    expect(imgs[0].h).toBe(200);
    expect(imgs[0].src.startsWith('data:image/png;base64,')).toBe(true);
    expect(report.kept.join(' ')).toMatch(/1 imagen/);
  });

  it('move with inserted and deleted rows, without touching the picture', () => {
    const img = image();
    expect(moveImages([img], { sheetId: 's', axis: 'row', kind: 'insert', at: 1, count: 2 })![0].at).toEqual({ r: 5, c: 2 });
    expect(moveImages([img], { sheetId: 's', axis: 'col', kind: 'delete', at: 1, count: 3 })![0].at).toEqual({ r: 3, c: 1 });
    const wb = newWorkbook();
    wb.sheets[0].layout = { images: [img] };
    const next = applyStructure(wb, { sheetId: wb.sheets[0].id, axis: 'row', kind: 'insert', at: 0, count: 1 });
    expect(next.sheets[0].layout?.images?.[0]).toMatchObject({ at: { r: 4, c: 2 }, src: PNG });
  });
});
