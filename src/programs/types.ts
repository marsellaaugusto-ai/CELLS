import type { Value } from '../model/types';
import type { RecorridoMarco } from '../vendor/motor-esquemas';

// Programas: small programs drawn as nodes joined by wires (Programas mode). Each one is a sheet
// function: =COLLATZ(A1), or =PROGRAMA("COLLATZ"; A1). Values on the wires are the same as a
// cell's (a number, text, a boolean, an error) or a matrix, as a spilled range.
//
// There is only one kind of wire, for data. Repetition lives in frames: an Iterar frame runs its
// inner nodes again and again, each round's new values becoming the next round's current ones;
// a Para cada frame runs them once per element of a list. Outside a frame the wires can't form
// a loop.

/** What travels on a wire: a value, or a matrix (rows of values). */
export type PValue = Value | Value[][];

interface NodeBase {
  id: string;
  /** Top-left corner on the editor's canvas, in canvas pixels. */
  x: number;
  y: number;
  /** The frame (Iterar or Para cada) this node is inside, if any. */
  parent?: string;
  /** Its value's unit, to show it (typed in the engine's editor; it doesn't change the calculation). */
  unit?: string;
}

/** An argument of the function: =COLLATZ(A1) gives the first one A1's value. */
export interface InputNode extends NodeBase {
  kind: 'input';
  /** Its name, by which formulas can also read it without a wire. */
  name: string;
  /** The value used to try the program in the editor. */
  sample: string;
  /** What it is, in words. */
  about?: string;
}

/** A fixed value written as a formula without variables: 2, 1+2i, {1;2;3}, PI()/4. */
export interface ValueNode extends NodeBase {
  kind: 'value';
  formula: string;
  /** What it is ("divisor"), shown on its chip next to the value. */
  label?: string;
}

/** Any sheet formula; its variables (n, x, z…) are its inputs. */
export interface FormulaNode extends NodeBase {
  kind: 'formula';
  formula: string;
  /** A name shown on the node ("paso", "error"). */
  label?: string;
}

/** Por tramos: the first condition that holds picks its formula, else the last one. */
export interface CasesNode extends NodeBase {
  kind: 'cases';
  cases: { when: string; then: string }[];
  otherwise: string;
  label?: string;
}

/**
 * Iterar: repeats its inner nodes. Each state variable starts from its initial value (a wire into
 * the frame), and each round its new value comes from the wire into «nuevo». It stops when the
 * condition holds, when the states stop changing (tolerance), when a state repeats (a cycle),
 * on an error, or at the round limit.
 */
export interface IterateNode extends NodeBase {
  kind: 'iterate';
  w: number;
  h: number;
  states: string[];
  /** Stop when this formula (of the states and k) is true, checked before each round. */
  stop: string;
  /** Stop when no state changes by more than this (blank: don't check). */
  tol: number | null;
  /** At most this many rounds. */
  max: number;
  /** Calculate its rounds with fractions (BigInt), not decimals: nothing is rounded. */
  exact?: boolean;
  /** false: don't stop when a state repeats. */
  cycle?: false;
  /** The names given to what comes out of it (port → name), to read it by name in the engine's editor. */
  names?: Record<string, string>;
  label?: string;
  /** The engine's chart of its rounds, beside the frame in R4 (absent: not shown). */
  path?: RecorridoMarco;
  /** Where that chart was left by hand, from the frame's corner (absent: the engine puts it beside the frame). */
  pathAt?: { x: number; y: number };
}

/** Para cada: runs its inner nodes once per element of a list, and gathers the results. */
export interface EachNode extends NodeBase {
  kind: 'each';
  w: number;
  h: number;
  /** The name of the element (x) and of its position (i, from 1). */
  item: string;
  index: string;
  /**
   * With a matrix of several rows and columns: 'rows' goes row by row (each one a list), as the
   * frames made in the engine's editor do; absent, element by element.
   */
  by?: 'rows';
  /** As in an Iterar: the name given to the list that comes out. */
  names?: Record<string, string>;
  label?: string;
  /** The engine's chart of its rounds, beside the frame in R4 (absent: not shown). */
  path?: RecorridoMarco;
  /** Where that chart was left by hand, from the frame's corner (absent: the engine puts it beside the frame). */
  pathAt?: { x: number; y: number };
}

/**
 * Alto: inside an Iterar frame, a condition read with the values of each round, before it runs;
 * when it holds the frame stops there (the current values are the final ones).
 */
export interface StopNode extends NodeBase {
  kind: 'stop';
  formula: string;
  label?: string;
}

/** A result of the program; the first one is what the function gives unless another is asked for. */
export interface OutputNode extends NodeBase {
  kind: 'output';
  name: string;
}

export type ProgramNode = InputNode | ValueNode | FormulaNode | CasesNode | StopNode | IterateNode | EachNode | OutputNode;
export type FrameNode = IterateNode | EachNode;
export type NodeKind = ProgramNode['kind'];

export interface PortRef {
  node: string;
  port: string;
}

export interface Wire {
  id: string;
  from: PortRef;
  to: PortRef;
}

export interface Program {
  id: string;
  /** The function's name: letters, digits, _ and dots, in capitals (COLLATZ, HERON.RAIZ). */
  name: string;
  /** What it does, shown in the panel and in the formula help. */
  about?: string;
  nodes: ProgramNode[];
  wires: Wire[];
  /** Other starting values drawn in the Gráfico beside the sample's, to compare (1+2i, 6+4i). */
  compare?: string[];
  /** Where Gráfico → A la hoja wrote its live columns: written again when a starting value is added or taken away. */
  sheetLink?: SheetLink;
}

/** A table of paths in the sheet: its top-left cell, and the frame and state it draws. */
export interface SheetLink {
  sheetId: string;
  r: number;
  c: number;
  frame: string;
  state: string;
}

export const isFrame = (n: ProgramNode): n is FrameNode => n.kind === 'iterate' || n.kind === 'each';
