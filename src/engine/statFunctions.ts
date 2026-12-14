import FormulaParser from 'fast-formula-parser';
import { calcNote } from './calcContext';
import { columnsIn, given, number, numbersIn, word, type Arg } from './fnArgs';
import { MAX_SPILL_CELLS } from './spill';
import { fitAll } from '../stats/fit';
import { GENERATORS, GEN_PARAMS, genProblem, latinHypercube, rng, sample, type Gen } from '../stats/random';
import { anova, bootstrap, chiSquare, shapiroWilk, spearman, type Statistic } from '../stats/tests';

// The sheet's statistics beyond Excel's (src/stats/). Spanish names in translate.ts.
//   =ALEATORIO.SEMILLA(n; [semilla]; [distribución]; [p1]; [p2]; [p3])   a column that repeats
//   =HIPERCUBO.LATINO(n; [variables]; [semilla])                         n × k points in [0, 1)
//   =SHAPIRO.WILK(datos; ["W"])                                          p of normality (or W)
//   =ANOVA.UN.FACTOR(grupo1; [grupo2]; …)   or one block, a group per column: p
//   =PRUEBA.CHI.INDEPENDENCIA(tabla)                                     p of χ² on counts
//   =SPEARMAN(x; y)                                                       rank correlation
//   =BOOTSTRAP.IC(datos; ["media"|"mediana"|"desvest"]; [nivel]; [repeticiones]; [semilla])
//   =AJUSTAR.DISTRIBUCION(datos)        a table of fitted distributions, best AIC first

const { FormulaError } = FormulaParser;

const fail = (note: string, code = '#VALUE!'): never => {
  calcNote(note);
  throw new FormulaError(code);
};

function count(arg: Arg | undefined, what: string, max = MAX_SPILL_CELLS): number {
  const n = Math.floor(number(arg, NaN));
  if (!(n >= 1)) fail(`${what} tiene que ser un número entero positivo.`);
  if (n > max) fail(`Son demasiados: a lo sumo ${max.toLocaleString('es')} celdas.`, '#NUM!');
  return n;
}

function generator(arg: Arg | undefined): Gen {
  const w = word(arg) || 'uniforme';
  const g = GENERATORS.find((x) => x === w || x.startsWith(w));
  return g ?? fail(`Distribución desconocida «${w}». Puede ser: ${GENERATORS.join(', ')}.`);
}

export const STAT_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  SEEDEDRAND: (n, seed, dist, p1, p2, p3) => {
    const size = count(n, 'La cantidad');
    const gen = generator(dist);
    const { defaults } = GEN_PARAMS[gen];
    const params = defaults.map((d, i) => number([p1, p2, p3][i], d));
    const problem = genProblem(gen, params);
    if (problem) fail(problem, '#NUM!');
    return sample(gen, params, size, rng(number(seed, 1))).map((v) => [v]);
  },
  LATINHYPERCUBE: (n, k, seed) => {
    const rows = count(n, 'La cantidad de puntos');
    const cols = count(given(k) ? k : { value: 1 }, 'La cantidad de variables', Math.max(1, Math.floor(MAX_SPILL_CELLS / rows)));
    return latinHypercube(rows, cols, rng(number(seed, 1)));
  },
  SHAPIROWILK: (data, what) => {
    const xs = numbersIn(data);
    if (xs.length < 3) fail('Shapiro–Wilk necesita al menos 3 datos.', '#NUM!');
    if (xs.length > 5000) fail('Shapiro–Wilk vale hasta 5000 datos.', '#NUM!');
    const out = shapiroWilk(xs) ?? fail('Todos los datos son iguales: no hay forma que comparar.', '#DIV/0!');
    return word(what) === 'w' ? out.w : out.p;
  },
  ANOVAONEWAY: (...groups) => {
    const list = groups.length === 1 ? columnsIn(groups[0]) : groups.map(numbersIn);
    const out = anova(list) ?? fail('Hacen falta al menos dos grupos con datos, algún grupo con más de un dato, y que no sean todos iguales.', '#DIV/0!');
    if (list.some((g) => g.length < 2)) calcNote('Hay un grupo con un solo dato: su variación no cuenta.');
    return out.p;
  },
  CHIINDEP: (table) => {
    const v = table?.value;
    const rows = (Array.isArray(v) ? (v as unknown[][]) : [[v]]).map((r) => r.map((x) => {
      if (x instanceof FormulaError) throw x;
      if (typeof x !== 'number' || x < 0) fail('La tabla tiene que tener solo conteos (números ≥ 0).');
      return x as number;
    }));
    const out = chiSquare(rows) ?? fail('Hace falta una tabla de al menos 2 × 2, sin filas ni columnas en cero.', '#DIV/0!');
    if (out.smallShare > 0.2) calcNote(`En el ${Math.round(out.smallShare * 100)} % de las celdas se esperan menos de 5 casos: la prueba χ² no es confiable (juntá categorías o usá más datos).`);
    return out.p;
  },
  SPEARMAN: (x, y) => {
    const a = numbersIn(x), b = numbersIn(y);
    if (a.length !== b.length) fail('Las dos listas tienen que tener la misma cantidad de números.');
    return (spearman(a, b) ?? fail('Hacen falta al menos 3 pares, y que ninguna lista sea constante.', '#DIV/0!')).r;
  },
  BOOTSTRAPCI: (data, stat, level, reps, seed) => {
    const xs = numbersIn(data);
    const w = word(stat) || 'media';
    const s = (['media', 'mediana', 'desvest'] as Statistic[]).find((k) => k.startsWith(w)) ?? fail('El estadístico puede ser "media", "mediana" o "desvest".');
    const lv = number(level, 0.95);
    if (!(lv > 0 && lv < 1)) fail('El nivel va entre 0 y 1 (por ejemplo 0,95).', '#NUM!');
    const out = bootstrap(xs, s, rng(number(seed, 1)), lv, count(given(reps) ? reps : { value: 2000 }, 'Las repeticiones', 100_000)) ?? fail('Hacen falta al menos 2 datos.', '#NUM!');
    if (xs.length < 10) calcNote('Con menos de 10 datos el intervalo bootstrap es poco confiable.');
    return [[out.low, out.high]];
  },
  FITDIST: (data) => {
    const xs = numbersIn(data);
    const fits = fitAll(xs);
    if (!fits.length) fail('Hacen falta al menos 3 datos distintos.', '#NUM!');
    const best = fits[0].aic;
    return [
      ['Distribución', 'AIC', 'ΔAIC', 'KS', 'Parámetros'],
      ...fits.map((f) => [f.label, f.aic, f.aic - best, f.ks, f.params.map((p) => `${p.name} = ${+p.value.toPrecision(4)}`.replace('.', ',')).join('; ')]),
    ];
  },
};
