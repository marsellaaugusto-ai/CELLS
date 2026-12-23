import type { Workbook } from '../model/types';

// The examples offered in the Guía panel. Each opens as a new workbook of its own.
// Each is loaded only when opened, so the examples don't weigh on the app's first load.
// They are kept small (a few hundred cells in a loop at most) so a modest computer runs them.

export interface Example {
  id: string;
  title: string;
  /** The subject, as a short tag. */
  subject: string;
  /** What it shows and what to try, in one or two sentences. */
  about: string;
  build(): Promise<Workbook>;
}

export const EXAMPLES: Example[] = [
  {
    id: 'placa',
    title: 'Placa con calor',
    subject: 'Transferencia de calor',
    about: 'Ecuación de Laplace con diferencias finitas. Cambiá los bordes y mirá el mapa de temperaturas.',
    build: () => import('./heat').then((m) => m.heatPlate()),
  },
  {
    id: 'conducto',
    title: 'Conducto con caño caliente',
    subject: 'Transferencia de calor',
    about: 'Laplace con un obstáculo a temperatura fija. Movés el caño escribiendo en las celdas.',
    build: () => import('./heat').then((m) => m.hotDuct()),
  },
  {
    id: 'barra',
    title: 'Barra que se calienta',
    subject: 'Transferencia de calor',
    about: 'La ecuación del calor en el tiempo, paso a paso: el calor entra por un extremo y avanza. Con deslizadores para reproducir.',
    build: () => import('./heat').then((m) => m.heatingBar()),
  },
  {
    id: 'barra-fria',
    title: 'Barra que se enfría',
    subject: 'Transferencia de calor',
    about: 'La ecuación del calor resuelta en la hoja y verificada con sus propias derivadas: DERIVADA.PARCIAL en t y en x, ESTABILIDAD.CALOR, y un sensor con ruido que hay que SUAVIZAR antes de derivar.',
    build: () => import('./coolingBar').then((m) => m.coolingBar()),
  },
  {
    id: 'auto',
    title: 'Flujo de aire sobre un auto',
    subject: 'Mecánica de fluidos',
    about: 'Flujo potencial: la función de corriente ψ dibuja cómo el aire rodea el auto.',
    build: () => import('./flow').then((m) => m.carFlow()),
  },
  {
    id: 'cavidad',
    title: 'Cavidad con tapa móvil',
    subject: 'Mecánica de fluidos',
    about: 'Navier–Stokes en función de corriente y vorticidad: un remolino que cambia con Reynolds.',
    build: () => import('./flow').then((m) => m.lidCavity()),
  },
  {
    id: 'puente',
    title: 'Puente reticulado',
    subject: 'Estructuras',
    about: 'Método de rigidez (elementos finitos): K·u = F, desplazamientos y esfuerzos en cada barra.',
    build: () => import('./truss').then((m) => m.trussBridge()),
  },
  {
    id: 'viga',
    title: 'Viga continua',
    subject: 'Estructuras',
    about: 'Método de rigidez con las matrices armadas celda por celda: k₁ y k₂ de cada tramo, la K de la viga sumando sus entradas, el sistema de los giros libres, reacciones y controles que verifican.',
    build: () => import('./beam').then((m) => m.continuousBeam()),
  },
  {
    id: 'cafe',
    title: 'Un café que se enfría',
    subject: 'Ecuaciones diferenciales',
    about: 'Método de Euler contra la solución exacta, con la derivada y la integral numéricas.',
    build: () => import('./cooling').then((m) => m.coffeeCooling()),
  },
  {
    id: 'numeros',
    title: 'Teoría de números',
    subject: 'Aritmética',
    about: 'Paridad, primos, divisores, factorización, M.C.D y M.C.M del 1 al 60.',
    build: () => import('./numbers').then((m) => m.numberTable()),
  },
  {
    id: 'matrices',
    title: 'Álgebra lineal',
    subject: 'Matrices',
    about: 'Rango, determinante, autovalores, polinomios característico y minimal, forma de Jordan y signatura de una matriz.',
    build: () => import('./linear').then((m) => m.linearAlgebra()),
  },
  {
    id: 'matrices2',
    title: 'Álgebra lineal II',
    subject: 'Matrices',
    about: 'Gauss paso a paso, LU, QR, Cholesky, SVD, Gram–Schmidt, mínimos cuadrados, productos y proyecciones, y la dinámica Aᵏx de Markov y Leslie.',
    build: () => import('./linear2').then((m) => m.linearAlgebra2()),
  },
  {
    id: 'espacios',
    title: 'Espacios vectoriales',
    subject: 'Matrices',
    about: 'Combinación lineal sobre la cuadrícula de una base, cambio de base, núcleo e imagen, el plano que pasa de I a A, la búsqueda de autovectores y Gram–Schmidt paso a paso.',
    build: () => import('./spaces').then((m) => m.vectorSpaces()),
  },
  {
    id: 'lienzo',
    title: 'Lienzo de funciones',
    subject: 'Cálculo y álgebra lineal',
    about: 'Una parábola con su recta tangente, la cónica de una matriz, dos vectores y una rosa polar, dibujados desde la hoja.',
    build: () => import('./canvas').then((m) => m.functionCanvas()),
  },
  {
    id: 'complejos',
    title: 'Números complejos',
    subject: 'Álgebra',
    about: 'Suma, producto, módulo, argumento, forma polar y CCR en el plano de Argand, y las raíces n-ésimas como un polígono regular.',
    build: () => import('./complex').then((m) => m.complexNumbers()),
  },
  {
    id: 'zeta',
    title: 'Zeta de Riemann',
    subject: 'Análisis complejo',
    about: 'El relieve de ζ(s) en 3D con su polo y sus ceros, la recta crítica con Z(t) de Hardy, y el producto de Euler sobre los primos contra la serie, con L(s, χ₄).',
    build: () => import('./zeta').then((m) => m.riemannZeta()),
  },
  {
    id: 'espacio-tiempo',
    title: 'Espacio-tiempo curvo',
    subject: 'Física · relatividad',
    about: 'La superficie de Flamm de una masa M y radio R: comprimí el cuerpo con el deslizador hasta que se vuelve un agujero negro.',
    build: () => import('./physics').then((m) => m.spacetime()),
  },
  {
    id: 'hidrogeno',
    title: 'Átomo de hidrógeno',
    subject: 'Física · cuántica',
    about: 'Los orbitales ψₙₗₘ de Schrödinger en 3D, con n, l y m en deslizadores, y la probabilidad radial.',
    build: () => import('./physics').then((m) => m.hydrogenAtom()),
  },
  {
    id: 'calculo',
    title: 'Cálculo',
    subject: 'Cálculo',
    about: 'La secante que se vuelve tangente, sumas de Riemann, polinomios de Taylor, el método de Euler y un área en polares, con sus parámetros en la hoja.',
    build: () => import('./calculus').then((m) => m.calculus()),
  },
  {
    id: 'derivadas',
    title: 'Derivadas e integrales',
    subject: 'Cálculo',
    about: 'DERIVAR, DERIVADA, INTEGRAR y EVALUAR: derivadas con números y con símbolos, integrales impropias, y avisos donde no hay derivada o la integral diverge. Un lienzo con f, f′ y ∫f.',
    build: () => import('./derivatives').then((m) => m.derivatives()),
  },
  {
    id: 'probetas',
    title: 'Probetas de hormigón',
    subject: 'Estadística',
    about: 'Datos de laboratorio para el panel Datos → Estadística: resumen, histograma con la distribución ajustada, normalidad, ANOVA entre plantas, la curva del curado y χ² en una tabla de fallas. Con ALEATORIO.SEMILLA y el hipercubo latino.',
    build: () => import('./concreteStats').then((m) => m.concreteStats()),
  },
  {
    id: 'formato-condicional',
    title: 'Formato condicional',
    subject: 'Estadística',
    about: 'Anomalías de temperatura con una escala divergente centrada en 0 (los mismos colores en 3D) y un control de lotes con bandas, umbrales leídos de celdas, lotes repetidos, texto y una fórmula propia que marca la fila.',
    build: () => import('./condFormatExample').then((m) => m.condFormatExample()),
  },
  {
    id: 'calculo-exacto',
    title: 'Cálculo exacto',
    subject: 'Matemática',
    about: 'Fracciones sin redondear: por qué 0,1 + 0,2 no da 0,3 con decimales y con EXACTO sí, el método de Herón con todas las cifras, la matriz de Hilbert cuya inversa con decimales sale mal y con MINVERSA.EXACTA da enteros, factoriales enormes y decimales periódicos.',
    build: () => import('./exactCalc').then((m) => m.exactCalc()),
  },
  {
    id: 'tres-d',
    title: 'Vistas en 3D',
    subject: 'Visualización',
    about: 'Una partícula en espiral con seis variables (x, y, z, color, tamaño y tiempo en un deslizador), una superficie que lee una celda y barras 3D.',
    build: () => import('./space').then((m) => m.space3d()),
  },
  {
    id: 'finanzas',
    title: 'Finanzas',
    subject: 'Finanzas',
    about: 'Un proyecto con VAN, TIR, TIRM, recupero e índice de rentabilidad, su flujo de fondos y su cascada; un préstamo en sistema francés y un bono con precio, rendimiento y duración.',
    build: () => import('./finance').then((m) => m.finance()),
  },
  {
    id: 'optimizacion',
    title: 'Optimización',
    subject: 'Investigación operativa',
    about: 'La mezcla de producción que más gana con recursos limitados (lineal, con enteros) y la lata que usa menos chapa (no lineal). Se resuelven con Explorar → Solver.',
    build: () => import('./optimize').then((m) => m.optimization()),
  },
  {
    id: 'inventario',
    title: 'Inventario',
    subject: 'Planilla básica',
    about: 'Una lista de precios: fórmulas copiadas, una suma y formato de moneda.',
    build: () => import('../model/sample').then((m) => m.sampleWorkbook()),
  },
];
