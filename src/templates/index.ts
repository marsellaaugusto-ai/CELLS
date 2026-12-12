import type { Workbook } from '../model/types';

// The templates offered in Archivo → Plantillas: ready-made books for everyday work, each opening
// as a new book of its own. Like the examples, each is loaded only when it is opened.

export type TemplateGroup = 'Hogar' | 'Trabajo' | 'Finanzas' | 'Educación';

export interface Template {
  id: string;
  title: string;
  group: TemplateGroup;
  /** What it is for, in a sentence. */
  about: string;
  build(): Promise<Workbook>;
}

export const TEMPLATE_GROUPS: TemplateGroup[] = ['Hogar', 'Trabajo', 'Finanzas', 'Educación'];

export const TEMPLATES: Template[] = [
  {
    id: 'presupuesto',
    title: 'Presupuesto mensual',
    group: 'Hogar',
    about: 'Ingresos y gastos del mes, lo planeado contra lo real, el porcentaje usado de cada rubro y el ahorro.',
    build: () => import('./home').then((m) => m.monthlyBudget()),
  },
  {
    id: 'gastos',
    title: 'Control de gastos',
    group: 'Hogar',
    about: 'Un gasto por fila con categoría y medio de pago de una lista, filtros y un resumen por categoría con torta.',
    build: () => import('./home').then((m) => m.expenseLog()),
  },
  {
    id: 'compartidos',
    title: 'Gastos compartidos',
    group: 'Hogar',
    about: 'Para un viaje o una casa: quién pagó qué, cuánto le toca a cada uno y quién tiene que poner o recibir.',
    build: () => import('./home').then((m) => m.sharedExpenses()),
  },
  {
    id: 'factura',
    title: 'Presupuesto o factura',
    group: 'Trabajo',
    about: 'Datos del cliente, ítems con cantidad, precio y descuento, subtotal, IVA y total, lista para imprimir.',
    build: () => import('./work').then((m) => m.invoice()),
  },
  {
    id: 'inventario',
    title: 'Inventario',
    group: 'Trabajo',
    about: 'Productos con stock, mínimo y costo: valor del stock y aviso de «Reponer» cuando llega al mínimo.',
    build: () => import('./work').then((m) => m.inventory()),
  },
  {
    id: 'tareas',
    title: 'Lista de tareas',
    group: 'Trabajo',
    about: 'Responsable, prioridad, vencimiento y estado de cada tarea, con los días que faltan y el avance.',
    build: () => import('./work').then((m) => m.taskList()),
  },
  {
    id: 'horas',
    title: 'Registro de horas',
    group: 'Trabajo',
    about: 'Entrada, salida y descanso de cada día: las horas trabajadas, el total del mes y cuánto cobrar.',
    build: () => import('./work').then((m) => m.timesheet()),
  },
  {
    id: 'flujo',
    title: 'Flujo de caja',
    group: 'Finanzas',
    about: 'Ingresos y egresos de los doce meses, el neto y el saldo de cada mes, con minigráficos de tendencia.',
    build: () => import('./money').then((m) => m.cashFlow()),
  },
  {
    id: 'notas',
    title: 'Calificaciones',
    group: 'Educación',
    about: 'Notas de un curso con pesos, el promedio de cada alumno y su condición (promociona, regular o libre).',
    build: () => import('./school').then((m) => m.gradebook()),
  },
];
