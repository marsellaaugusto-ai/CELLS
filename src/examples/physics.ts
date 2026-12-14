import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import type { View3DSpec } from '../view3d/types';
import { SheetDraft, workbook } from './draft';

// Two pictures of modern physics, made to be moved with sliders:
//   • how a mass curves space: Flamm's surface of Schwarzschild's solution, for a body of mass M
//     and radius R (inside the body, the uniform-density interior solution). When R falls below
//     rₛ = 2GM/c² the body is a black hole: the horizon is a hole in the drawing;
//   • the hydrogen atom: ψₙₗₘ from Schrödinger's equation, its density in a plane, the shape of
//     its angular part and the radial probability, with n, l and m on sliders.

const head = { bold: true, tint: 'blue' as const };
const data = { tint: 'teal' as const, bold: true };
const result = { bold: true, numFmtCode: '0.000' };

/** r on the drawing's plane. */
const R = 'sqrt(x^2+y^2)';

export function spacetime(): Workbook {
  const s = new SheetDraft('Espacio-tiempo');
  s.title('A1', 'Cómo una masa curva el espacio · la superficie de Flamm (Schwarzschild)');
  s.note('A2', 'Una masa M curva el espacio a su alrededor. La superficie muestra esa curvatura en el plano del ecuador: la distancia medida por una regla, a lo largo de la superficie, es mayor que la que da r cerca de la masa. Unidades con G = c = 1, así que el radio de Schwarzschild es rₛ = 2M.');
  s.note('A3', 'Consigna: con el deslizador de R comprimí el cuerpo. Un planeta casi no curva el espacio; una estrella de neutrones lo curva mucho. Cuando R baja de rₛ, el cuerpo queda dentro de su horizonte: es un agujero negro y en la superficie aparece un hueco. Mirá también cómo se atrasa un reloj en la superficie.');

  s.set('A5', 'Masa M', head).set('B5', 1, data);
  s.slider('B5', { min: 0.1, max: 3, step: 0.05, mode: 'pingpong', seconds: 8 });
  s.set('A6', 'Radio del cuerpo R', head).set('B6', 6, data);
  s.slider('B6', { min: 0.2, max: 12, step: 0.1, mode: 'pingpong', seconds: 12 });
  s.variable('B5', 'M', 'Masa del cuerpo');
  s.variable('B6', 'R', 'Radio del cuerpo');
  s.set('A7', 'Radio de Schwarzschild rₛ = 2GM/c²').set('B7', '=2*B5', result);
  s.variable('B7', 'r_s', 'Radio de Schwarzschild');
  s.set('A8', 'Compacidad rₛ/R').set('B8', '=B7/B6', result);
  s.set('A9', '¿Qué es?').set('B9', '=SI(B6<=B7;"Agujero negro: el cuerpo está dentro de su horizonte";SI(B8>0,2;"Estrella de neutrones: curva mucho el espacio";SI(B8>0,02;"Estrella muy densa (enana blanca exagerada)";"Planeta o estrella común (exagerado)")))', { bold: true });
  s.set('A10', 'Radio dibujado (el mayor entre R y rₛ)').set('B10', '=MAX(B6;B7)', result);
  s.set('A11', 'Horizonte: hueco de radio').set('B11', '=SI(B6<=B7;B7;0)', result);
  s.set('A12', 'Reloj en la superficie: segundos por segundo lejos').set('B12', '=SI(B6>B7;RAIZ(1-B8);0)', result);
  s.set('A13', 'Velocidad de escape / c').set('B13', '=MIN(1;RAIZ(B8))', result);
  s.note('A15', 'En la realidad: la Tierra tiene rₛ/R ≈ 1,4·10⁻⁹ (rₛ ≈ 9 mm), el Sol 4·10⁻⁶ (rₛ ≈ 3 km), una enana blanca ~10⁻⁴ y una estrella de neutrones ~0,4. Acá la escala está exagerada para que se vea.');
  s.set('A17', 'Cuerpo', head).set('B17', 'Masa (kg)', head).set('C17', 'Radio (m)', head).set('D17', 'rₛ (m)', head).set('E17', 'rₛ/R', head);
  const bodies: [string, number, number][] = [
    ['Tierra', 5.972e24, 6.371e6],
    ['Júpiter', 1.898e27, 6.9911e7],
    ['Sol', 1.989e30, 6.957e8],
    ['Enana blanca (Sirio B)', 2.04e30, 5.8e6],
    ['Estrella de neutrones', 2.8e30, 1.2e4],
  ];
  bodies.forEach(([name, m, r], i) => {
    const row = 18 + i;
    s.set(`A${row}`, name).set(`B${row}`, m, { numFmtCode: '0.00E+00' }).set(`C${row}`, r, { numFmtCode: '0.00E+00' });
    s.set(`D${row}`, `=2*6,674E-11*B${row}/299792458^2`, { numFmtCode: '0.00E+00' });
    s.set(`E${row}`, `=D${row}/C${row}`, { numFmtCode: '0.0E+00' });
  });
  s.width('A', 'A', 300).width('B', 'B', 330).width('C', 'E', 110);

  // Outside: z = 2√(rₛ(r − rₛ)). Inside the body (uniform density), the interior solution, joined
  // at R. The last term is 0, or not a number inside a horizon: there the surface has a hole.
  const flamm =
    `2*sqrt($B$7*(max(${R};$B$10)-$B$7))` +
    ` + sqrt($B$10^3/$B$7)*(sqrt(1-$B$7/$B$10)-sqrt(1-$B$7*min(x^2+y^2;$B$10^2)/$B$10^3))` +
    ` + 0*sqrt(${R}-$B$11)`;
  // Newton's potential −M/r (inside, −M(3R² − r²)/2R³): the rubber sheet of the classroom.
  const newton = `-$B$5/max(${R};$B$10) - $B$5*((3*$B$10^2-min(x^2+y^2;$B$10^2))/(2*$B$10^3)-1/max(${R};$B$10))`;
  const views: View3DSpec[] = [
    { id: `${s.id}-flamm`, kind: 'surface', title: 'El espacio curvado por M (Flamm)', expr: flamm, x0: '-15', x1: '15', y0: '-15', y1: '15', n: 119 },
    { id: `${s.id}-newton`, kind: 'surface', title: 'Pozo de potencial de Newton −M/r', expr: newton, x0: '-15', x1: '15', y0: '-15', y1: '15', n: 81, closed: true },
  ];
  s.layout.views3d = views;
  const profile = newCanvas([newLayer('function', 0, { expr: flamm.replaceAll(R, 'abs(x)').replaceAll('x^2+y^2', 'x^2') })], 'tab');
  profile.title = 'El perfil de la superficie (corte por y = 0)';
  s.layout.canvases = [profile];
  return workbook('Espacio-tiempo curvo', s);
}

export function hydrogenAtom(): Workbook {
  const s = new SheetDraft('Hidrógeno');
  s.title('A1', 'El átomo de hidrógeno · la ecuación de Schrödinger resuelta: ψₙₗₘ = Rₙₗ(r)·Yₗₘ(θ, φ)');
  s.note('A2', 'El electrón no tiene una órbita: tiene una función de onda ψ, y |ψ|² es la probabilidad de encontrarlo en cada lugar. n fija la energía (−13,6 eV/n²), l la forma (s, p, d, f) y m su orientación. Las distancias van en radios de Bohr (a₀ ≈ 0,529 Å).');
  s.note('A3', 'Consigna: subí n y mirá crecer el orbital y aparecer nodos (esferas donde ψ = 0: hay n − l − 1). Con l = 1 y m = −1, 0, 1 tenés los orbitales p: en el plano xz se ven p_x (m = 1) y p_z (m = 0). En 3D: ψ (arriba lo positivo, abajo lo negativo), la densidad |ψ|² y la forma angular |Yₗₘ|.');

  s.set('A5', 'n (nivel de energía)', head).set('B5', 2, data);
  s.slider('B5', { min: 1, max: 4, step: 1, mode: 'loop', seconds: 8 });
  s.set('A6', 'l (forma: 0 s, 1 p, 2 d, 3 f)', head).set('B6', 1, data);
  s.slider('B6', { min: 0, max: 3, step: 1, mode: 'loop', seconds: 8 });
  s.set('A7', 'm (orientación, de −l a l)', head).set('B7', 0, data);
  s.slider('B7', { min: -3, max: 3, step: 1, mode: 'loop', seconds: 10 });
  s.variable('B5', 'n', 'Número cuántico principal');
  s.variable('B6', 'l', 'Número cuántico azimutal');
  s.variable('B7', 'm', 'Número cuántico magnético');
  s.set('A8', '¿Van juntos?').set('B8', '=SI(Y(B6<B5;ABS(B7)<=B6);"Sí";"No: tiene que ser l < n y |m| ≤ l")', { bold: true });
  s.set('A9', 'Orbital').set('B9', '=SI(B6<B5;B5&ELEGIR(B6+1;"s";"p";"d";"f");"—")', { bold: true });
  s.set('A10', 'Energía Eₙ (eV)').set('B10', '=H.ENERGIA(B5)', result);
  s.set('A11', 'Nodos radiales n − l − 1').set('B11', '=MAX(0;B5-B6-1)');
  s.set('A12', 'Nodos angulares l').set('B12', '=B6');
  s.set('A13', 'Tamaño de la vista (a₀)').set('B13', '=3*B5^2+4', result);
  s.variable('B13', 'L', 'Mitad del lado de la vista');
  s.set('A14', 'Fotón al bajar de n a 1 (nm)').set('B14', '=SI(B5>1;1239,84/(H.ENERGIA(B5)-H.ENERGIA(1));"—")', result);

  // The radial probability P(r) = r²·R(r)²: where the electron is most likely, by distance.
  s.set('D4', 'r (a₀)', head).set('E4', 'P(r) = r²R²', head).set('F4', 'Rₙₗ(r)', head);
  const rows = 81;
  for (let i = 0; i < rows; i++) {
    const row = 5 + i;
    s.set(`D${row}`, i === 0 ? 0 : `=D${row - 1}+$B$13/40`, { numFmtCode: '0.00' });
    s.set(`E${row}`, `=SI.ERROR(D${row}^2*F${row}^2;"")`, { numFmtCode: '0.0000' });
    s.set(`F${row}`, `=SI.ERROR(H.RADIAL($B$5;$B$6;D${row});"")`, { numFmtCode: '0.0000' });
  }
  s.set('A16', 'r más probable (a₀)').set('B16', `=INDICE(D5:D${4 + rows};COINCIDIR(MAX(E5:E${4 + rows});E5:E${4 + rows};0))`, result);
  s.note('A17', 'Para 1s da 1 a₀: el radio de Bohr. Para cada n con l = n − 1 da n² a₀.');
  s.width('A', 'A', 260).width('B', 'B', 150).width('D', 'F', 100);

  const q = '$B$5;$B$6;$B$7';
  const half = { x0: '-$B$13', x1: '$B$13', y0: '-$B$13', y1: '$B$13' };
  const shape = `abs(ylm($B$6;$B$7;u;v))`;
  const views: View3DSpec[] = [
    { id: `${s.id}-psi`, kind: 'surface', title: 'ψ en el plano xz (arriba +, abajo −)', expr: `psi(${q};x;0;y)`, ...half, n: 101 },
    { id: `${s.id}-dens`, kind: 'surface', title: 'Densidad |ψ|² en el plano xz', expr: `psi(${q};x;0;y)^2`, ...half, n: 101, closed: true },
    {
      id: `${s.id}-forma`,
      kind: 'parametric',
      title: 'Forma angular |Yₗₘ(θ, φ)|',
      expr: `${shape}*sen(u)*cos(v)`,
      exprY: `${shape}*sen(u)*sen(v)`,
      exprZ: `${shape}*cos(u)`,
      x0: '0',
      x1: 'pi',
      y0: '0',
      y1: '2*pi',
      n: 72,
      equal: true,
      closed: true,
    },
  ];
  s.layout.views3d = views;
  const radial = newCanvas([newLayer('points', 0, { range: `D5:E${4 + rows}` })], 'tab');
  radial.title = 'Probabilidad radial P(r)';
  s.layout.canvases = [radial];
  return workbook('Átomo de hidrógeno', s);
}
