// Revisión automática de la presentación: busca lo que se ve mal en un esquema ya dibujado.
// - una pieza que se sale de su tarjeta o una ecuación que se sale de su caja;
// - un título cortado, o que pisa los márgenes de su franja o lomo;
// - un número partido en dos renglones;
// - dos tarjetas (o una tarjeta y un dato) encimadas;
// - en un gráfico, marcas encimadas o piezas fuera del marco;
// - un punto o un aro que no queda centrado sobre el borde de su nodo;
// - un cable que pasa por encima de un nodo;
// - una tarjeta o un dato fuera de la pantalla, o fuera de la vista de su esquema (recortado, hay que desplazar para verlo).

/** Para usar un id dentro de [atributo="…"] (CSS.escape, o lo mínimo donde no existe, como en las pruebas). */
const escaparSel = (x: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(x) : x.replace(/["\\]/g, '\\$&'));

import { revisarCables, type CableMuestreado } from './reglas-cables';

export interface Caja {
  l: number;
  t: number;
  r: number;
  b: number;
}

export type TipoProblema = 'desborde' | 'ecuacion-desborda' | 'titulo-cortado' | 'numero-partido' | 'superposicion' | 'recortado' | 'titulo-margen' | 'fuera-de-pantalla' | 'titulo-junta' | 'grafico' | 'puerto' | 'cable-cruza' | 'cables-encimados' | 'zona-cargada' | 'barra-corta' | 'insignia-tapa';

export interface Problema {
  tipo: TipoProblema;
  detalle: string;
  elemento?: Element;
  /** un aviso se lee, pero peor (por ejemplo un cruce de 30°); lo demás es un problema */
  severidad?: 'problema' | 'aviso';
}

export const dentro = (a: Caja, b: Caja, tol = 1.5) => a.l >= b.l - tol && a.t >= b.t - tol && a.r <= b.r + tol && a.b <= b.b + tol;
export const seCruzan = (a: Caja, b: Caja, tol = 2) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > tol && Math.min(a.b, b.b) - Math.max(a.t, b.t) > tol;

const caja = (e: Element): Caja => {
  const r = e.getBoundingClientRect();
  return { l: r.left, t: r.top, r: r.right, b: r.bottom };
};

/** Una pieza que no se muestra (por ejemplo la salida en el modo vertical) no se revisa. */
const oculto = (e: Element) => {
  const r = e.getBoundingClientRect();
  return r.width === 0 && r.height === 0;
};

const nombre = (e: Element) => (e.closest('.tj') as HTMLElement | null)?.dataset.titulo ?? e.closest('.grf-marco')?.querySelector('.grf-tit-texto')?.textContent ?? e.textContent?.slice(0, 30) ?? '';

export function revisar(raiz: ParentNode): Problema[] {
  const p: Problema[] = [];
  const tarjetas = [...raiz.querySelectorAll<HTMLElement>('.tj')];
  for (const tj of tarjetas) {
    const c = caja(tj);
    tj.querySelectorAll('[data-pieza]').forEach((pieza) => {
      if (oculto(pieza)) return;
      if (!dentro(caja(pieza), c)) p.push({ tipo: 'desborde', detalle: `«${pieza.getAttribute('data-pieza')}» se sale de «${nombre(tj)}»`, elemento: pieza });
    });
    const ec = tj.querySelector('.ec');
    const mt = ec?.querySelector('.mt');
    // R4: las juntas en inglete salen de las esquinas de la ventana; el título tiene que quedar entre ellas
    // (una tarjeta plegada no tiene ventana ni juntas)
    const titR4 = tj.closest('.r4') && ec && !oculto(ec) ? tj.querySelector('.tit-texto') : null;
    if (titR4 && ec && !oculto(titR4)) {
      const t = caja(titR4);
      const v = caja(ec);
      const fuera = tj.dataset.modo === 'v' ? t.t < v.t - 1.5 || t.b > v.b + 1.5 : t.l < v.l - 1.5 || t.r > v.r + 1.5;
      if (fuera) p.push({ tipo: 'titulo-junta', detalle: `el título de «${nombre(tj)}» cruza las juntas del marco`, elemento: titR4 });
    }
    if (ec && mt && !dentro(caja(mt), caja(ec))) p.push({ tipo: 'ecuacion-desborda', detalle: `la ecuación no entra en «${nombre(tj)}»`, elemento: mt });
    const tit = tj.querySelector<HTMLElement>('.tit-texto');
    if (tit && (tit.scrollWidth > tit.clientWidth + 1 || tit.scrollHeight > tit.clientHeight + 1 || !dentro(caja(tit), c))) {
      p.push({ tipo: 'titulo-cortado', detalle: `el título de «${nombre(tj)}» no entra`, elemento: tit });
    } else if (tit) {
      // el título tiene que quedar dentro de su franja o lomo, sin pisar los márgenes (el relleno)
      const banda = tit.parentElement!;
      const b = caja(banda);
      const e = getComputedStyle(banda);
      // los rellenos vienen sin el zoom del esquema; las cajas, con zoom
      const z = banda.offsetWidth ? (b.r - b.l) / banda.offsetWidth : 1;
      const util: Caja = { l: b.l + z * parseFloat(e.paddingLeft), t: b.t + z * parseFloat(e.paddingTop), r: b.r - z * parseFloat(e.paddingRight), b: b.b - z * parseFloat(e.paddingBottom) };
      if (!oculto(tit) && !dentro(caja(tit), util)) p.push({ tipo: 'titulo-margen', detalle: `el título de «${nombre(tj)}» pisa los márgenes de su ${tj.dataset.modo === 'v' ? 'lomo' : 'franja'}`, elemento: tit });
    }
  }
  raiz.querySelectorAll('.m-n, .v').forEach((num) => {
    if (num.getClientRects().length > 1) p.push({ tipo: 'numero-partido', detalle: `el número «${num.textContent}» quedó en dos renglones`, elemento: num });
  });
  const solidos = [...tarjetas, ...raiz.querySelectorAll<HTMLElement>('.dato, .grf-marco, .grp')];
  for (let i = 0; i < solidos.length; i++) for (let j = i + 1; j < solidos.length; j++) {
    // un nodo que contiene a otro (un programa abierto por dentro) no está «encimado» con lo que lleva adentro
    if (solidos[i].contains(solidos[j]) || solidos[j].contains(solidos[i])) continue;
    if (seCruzan(caja(solidos[i]), caja(solidos[j]))) p.push({ tipo: 'superposicion', detalle: `«${nombre(solidos[i])}» y «${nombre(solidos[j])}» están encimados`, elemento: solidos[j] });
  }
  // nada puede quedar a la derecha del borde de la ventana (ni escondido en un contenedor que se desplaza)
  const anchoVentana = document.documentElement.clientWidth;
  raiz.querySelectorAll('.tj, .dato').forEach((e) => {
    const c = caja(e);
    // (salvo en un esquema que se pidió ver en horizontal, desplazándolo: ahí es lo buscado)
    if (e.closest<HTMLElement>('.esc')?.dataset.desplazando === 'si') return;
    if (anchoVentana > 0 && !oculto(e) && (c.r > anchoVentana + 1 || c.l < -1)) p.push({ tipo: 'fuera-de-pantalla', detalle: `«${nombre(e)}» queda fuera de la pantalla`, elemento: e });
  });
  // gráficos: marcas de un mismo eje encimadas, rótulos o lecturas que se salen del marco
  raiz.querySelectorAll<HTMLElement>('.grf-marco').forEach((m) => {
    const titulo = m.querySelector('.grf-tit-texto')?.textContent ?? 'gráfico';
    const marcasG = [...m.querySelectorAll('.grf-marca')].map(caja);
    for (let i = 0; i < marcasG.length; i++) for (let j = i + 1; j < marcasG.length; j++) {
      if (seCruzan(marcasG[i], marcasG[j], 0.5)) {
        p.push({ tipo: 'grafico', detalle: `en «${titulo}» hay marcas de un eje encimadas`, elemento: m });
        return;
      }
    }
    const c = caja(m);
    m.querySelectorAll('.grf-rotulo, .grf-svg, .grf-ent, .grf-tit, .grf-res, .grf-sal, .grf-tit-texto, .grf-chips').forEach((e) => {
      if (!oculto(e) && !dentro(caja(e), c)) p.push({ tipo: 'grafico', detalle: `en «${titulo}», una pieza se sale del marco`, elemento: e });
    });
    const anchoV = document.documentElement.clientWidth;
    if (anchoV > 0 && c.r > anchoV + 1) p.push({ tipo: 'fuera-de-pantalla', detalle: `«${titulo}» queda fuera de la pantalla`, elemento: m });
  });
  // el botón «Personalizar» no puede tapar tarjetas, datos ni el encabezado de un gráfico
  raiz.querySelectorAll<HTMLElement>('.esc-ajustes').forEach((b) => {
    if (oculto(b)) return;
    const cb = caja(b);
    const esc = b.closest('.esc') ?? raiz;
    esc.querySelectorAll('.tj, .dato, .grf-tit-texto, .grf-ec').forEach((e) => {
      if (seCruzan(cb, caja(e))) p.push({ tipo: 'superposicion', detalle: `el botón «Personalizar» tapa «${nombre(e)}»`, elemento: e });
    });
  });
  // puntos y aros: centrados sobre el borde de su nodo (el lado que dice el puerto), y dentro de ese borde
  raiz.querySelectorAll<HTMLElement>('.pt[data-nodo]').forEach((pt) => {
    const esc = pt.closest('.esc');
    const id = escaparSel(pt.dataset.nodo!);
    const nodo = esc?.querySelector(`[data-n="${id}"]`) ?? esc?.querySelector(`[data-out="${id}"]`);
    if (!nodo) return;
    const a = caja(pt);
    const cx = (a.l + a.r) / 2;
    const cy = (a.t + a.b) / 2;
    const b0 = caja(nodo);
    // el borde de los puertos: el de afuera, o el medio del doble marco (R2)
    const z = (nodo as HTMLElement).offsetWidth ? (b0.r - b0.l) / (nodo as HTMLElement).offsetWidth : 1;
    const ins = (parseFloat(getComputedStyle(nodo).getPropertyValue('--puerto-inset')) || 0) * z;
    const b = { l: b0.l + ins, r: b0.r - ins, t: b0.t + ins, b: b0.b - ins };
    // 0,75 px: un puerto corrido un píxel ya se nota sobre un doble marco (en pantalla crece con el zoom)
    const tol = 0.75 * Math.max(1, z);
    const enX = cx >= b.l - tol && cx <= b.r + tol;
    const enY = cy >= b.t - tol && cy <= b.b + tol;
    const bien = { izq: Math.abs(cx - b.l) <= tol && enY, der: Math.abs(cx - b.r) <= tol && enY, arr: Math.abs(cy - b.t) <= tol && enX, aba: Math.abs(cy - b.b) <= tol && enX }[pt.dataset.lado as 'izq' | 'der' | 'arr' | 'aba'];
    if (bien === false) p.push({ tipo: 'puerto', detalle: `un puerto de «${nombre(nodo)}» no queda centrado sobre su borde`, elemento: pt });
  });
  // cables: ninguno puede pasar por encima de un nodo (se recorre cada cable cada 4 px)
  raiz.querySelectorAll<HTMLElement>('.esc').forEach((esc) => {
    const nodos = [...esc.querySelectorAll(':scope > .esc-lienzo .tj, :scope > .esc-lienzo .grf-marco, :scope > .esc-lienzo .dato')].map((e) => ({ e, c: caja(e) }));
    esc.querySelectorAll<SVGPathElement>(':scope > .esc-cables path').forEach((camino) => {
      if (typeof camino.getTotalLength !== 'function') return;
      let largo = 0;
      try {
        largo = camino.getTotalLength();
      } catch {
        return;
      }
      const m = camino.getScreenCTM();
      if (!m || !largo) return;
      const cruzados = new Set<Element>();
      for (let l = 10; l < largo - 10; l += 4) {
        const q = camino.getPointAtLength(l);
        const x = m.a * q.x + m.c * q.y + m.e;
        const y = m.b * q.x + m.d * q.y + m.f;
        for (const nd of nodos) if (x > nd.c.l + 3 && x < nd.c.r - 3 && y > nd.c.t + 3 && y < nd.c.b - 3) cruzados.add(nd.e);
      }
      cruzados.forEach((e) => p.push({ tipo: 'cable-cruza', detalle: `un cable pasa por encima de «${nombre(e)}»`, elemento: e }));
    });
  });
  // reglas de legibilidad de los cables (src/tarjeta/reglas-cables.ts): en R2, nunca dos cables de
  // señales distintas encimados; en todas las pieles, nada de zonas con muchos encuentros
  raiz.querySelectorAll<HTMLElement>('.esc').forEach((esc) => {
    const cables: CableMuestreado[] = [];
    esc.querySelectorAll<SVGPathElement>(':scope > .esc-cables path[data-senal]').forEach((camino) => {
      if (typeof camino.getTotalLength !== 'function') return;
      let largo = 0;
      try {
        largo = camino.getTotalLength();
      } catch {
        return;
      }
      const m = camino.getScreenCTM();
      if (!m || !largo) return;
      const pts = [];
      for (let l = 0; l <= largo; l += Math.min(3, largo)) {
        const q = camino.getPointAtLength(l);
        pts.push({ x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f });
      }
      cables.push({ senal: camino.dataset.senal ?? '', pts, une: camino.dataset.une?.split(' ') });
    });
    if (cables.length < 2) return;
    const en = esc.dataset.titulo ? ` en «${esc.dataset.titulo}»` : '';
    const puertos = [...esc.querySelectorAll(':scope > .esc-puertos svg.pts > *')].map((e) => {
      const b = e.getBoundingClientRect();
      return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
    });
    for (const z of revisarCables(cables, puertos, esc.classList.contains('r2'))) {
      const tipo = z.motivo === 'encimados' ? 'cables-encimados' : 'zona-cargada';
      p.push({ tipo, severidad: z.severidad, detalle: `${z.detalle}${en} (cerca de ${Math.round(z.donde.x)}, ${Math.round(z.donde.y)})`, elemento: esc });
    }
  });
  // la insignia de hallazgo no tapa ningún texto de su tarjeta
  raiz.querySelectorAll<HTMLElement>('.tj-hallazgo').forEach((m) => {
    const tj = m.closest('.tj');
    if (!tj || oculto(m)) return;
    const b = caja(m);
    for (const t of tj.querySelectorAll('.ent-s, .tit-texto, .tit-cod, .res > *, .sal-s')) {
      if (!oculto(t) && seCruzan(b, caja(t), 0.5)) {
        p.push({ tipo: 'insignia-tapa', detalle: `la insignia de «${nombre(tj)}» tapa un texto de la tarjeta`, elemento: tj });
        return;
      }
    }
  });
  // la barra de una fracción cubre todo lo de arriba y todo lo de abajo (con su margen)
  raiz.querySelectorAll<HTMLElement>('.m-frac:not(.m-binom)').forEach((f) => {
    if (oculto(f)) return;
    const barra = f.querySelector(':scope > .m-fbarra')?.getBoundingClientRect();
    if (!barra || !barra.width) return;
    for (const parte of f.querySelectorAll(':scope > .m-fn-num, :scope > .m-fn-den')) {
      for (const x of parte.querySelectorAll('*')) {
        const b = x.getBoundingClientRect();
        if (b.width && (b.left < barra.left - 0.5 || b.right > barra.right + 0.5)) {
          p.push({ tipo: 'barra-corta', detalle: `la barra de «${f.textContent?.slice(0, 30)}» no cubre ${parte.classList.contains('m-fn-num') ? 'el numerador' : 'el denominador'}`, elemento: f });
          return;
        }
      }
    }
  });
  raiz.querySelectorAll<HTMLElement>('.esc').forEach((esc) => {
    // un esquema que se pidió ver en horizontal se desplaza a propósito
    if (esc.dataset.desplazando === 'si') return;
    const r = esc.getBoundingClientRect();
    const vista: Caja = { l: r.left, t: r.top, r: r.left + esc.clientWidth, b: r.top + esc.clientHeight };
    esc.querySelectorAll('.tj, .dato, .esc-lienzo .grf-marco').forEach((e) => {
      if (!dentro(caja(e), vista)) p.push({ tipo: 'recortado', detalle: `«${nombre(e)}» queda fuera de la vista del esquema`, elemento: e });
    });
  });
  return p;
}
