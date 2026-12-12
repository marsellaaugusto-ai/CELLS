// Physical constants by name, for =CONSTANTE("g"): the value in SI (CODATA 2018, exact where the
// SI defines it) and its unit, so the unit check knows that =m*CONSTANTE("g") is a force.

export interface PhysConst {
  /** Names it answers to (the first is the one shown). */
  names: string[];
  label: string;
  value: number;
  unit: string;
}

export const CONSTANTS: PhysConst[] = [
  { names: ['g', 'gn'], label: 'aceleración de la gravedad estándar', value: 9.80665, unit: 'm/s^2' },
  { names: ['c', 'c0'], label: 'velocidad de la luz en el vacío', value: 299792458, unit: 'm/s' },
  { names: ['G'], label: 'constante de gravitación universal', value: 6.6743e-11, unit: 'N*m^2/kg^2' },
  { names: ['h'], label: 'constante de Planck', value: 6.62607015e-34, unit: 'J*s' },
  { names: ['hbar', 'ħ'], label: 'constante de Planck reducida', value: 1.054571817e-34, unit: 'J*s' },
  { names: ['k', 'kB'], label: 'constante de Boltzmann', value: 1.380649e-23, unit: 'J/K' },
  { names: ['NA'], label: 'número de Avogadro', value: 6.02214076e23, unit: '1/mol' },
  { names: ['R'], label: 'constante de los gases', value: 8.314462618, unit: 'J/(mol*K)' },
  { names: ['e', 'qe'], label: 'carga elemental', value: 1.602176634e-19, unit: 'C' },
  { names: ['me'], label: 'masa del electrón', value: 9.1093837015e-31, unit: 'kg' },
  { names: ['mp'], label: 'masa del protón', value: 1.67262192369e-27, unit: 'kg' },
  { names: ['eps0', 'ε0'], label: 'permitividad del vacío', value: 8.8541878128e-12, unit: 'F/m' },
  { names: ['mu0', 'μ0', 'µ0'], label: 'permeabilidad del vacío', value: 1.25663706212e-6, unit: 'N/A^2' },
  { names: ['sigma', 'σ'], label: 'constante de Stefan-Boltzmann', value: 5.670374419e-8, unit: 'W/(m^2*K^4)' },
  { names: ['F'], label: 'constante de Faraday', value: 96485.33212, unit: 'C/mol' },
  { names: ['atm'], label: 'atmósfera estándar', value: 101325, unit: 'Pa' },
  { names: ['T0'], label: 'cero de la escala Celsius', value: 273.15, unit: 'K' },
  { names: ['Vm'], label: 'volumen molar de un gas ideal (0 °C, 1 atm)', value: 22.41396954e-3, unit: 'm^3/mol' },
  { names: ['a0'], label: 'radio de Bohr', value: 5.29177210903e-11, unit: 'm' },
  { names: ['u', 'Da'], label: 'unidad de masa atómica', value: 1.6605390666e-27, unit: 'kg' },
  { names: ['rho_agua', 'ρagua'], label: 'densidad del agua (4 °C)', value: 999.97, unit: 'kg/m^3' },
  { names: ['gamma_agua', 'γagua'], label: 'peso específico del agua', value: 9806.65, unit: 'N/m^3' },
  { names: ['E_acero'], label: 'módulo de elasticidad del acero (típico)', value: 200e9, unit: 'Pa' },
];

/** The constant with that name: exact case first ("G" is not "g"), then without case. */
export function constantNamed(name: string): PhysConst | null {
  const n = name.trim();
  return CONSTANTS.find((c) => c.names.includes(n)) ?? CONSTANTS.find((c) => c.names.some((x) => x.toLowerCase() === n.toLowerCase())) ?? null;
}
