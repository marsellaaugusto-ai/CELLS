import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { WheelHint, useWheelHint, wheelZooms } from '../WheelHint';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { heatColor, phaseColor, unit, type Bounds, type Shape } from '../../view3d/build';

// The drawing of a 3D view, with three.js (loaded only when a view is shown). Drag to turn it,
// the wheel to zoom, the right button to move it. It draws only when something changes.

const ROW_COLORS = [0x4b9ff0, 0xe8743b, 0x5cc26a, 0xe9b326, 0xa77de0, 0xef7fb0, 0x2bb5c9, 0x9aa5b1];

/** From the shape's numbers to the drawing's box: each axis to [-1, 1], or one scale for all. */
function scaler(b: Bounds, equal: boolean) {
  const span = (r: [number, number]) => r[1] - r[0] || 1;
  const big = Math.max(span(b.x), span(b.y), span(b.z));
  const s = equal ? [2 / big, 2 / big, 2 / big] : [2 / span(b.x), 2 / span(b.y), 2 / span(b.z)];
  // Without one scale the height is drawn a bit flatter, so a relief reads as one.
  if (!equal) s[2] *= 0.7;
  const mid = [(b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2, (b.z[0] + b.z[1]) / 2];
  return {
    at: (x: number, y: number, z: number) => [(x - mid[0]) * s[0], (y - mid[1]) * s[1], (z - mid[2]) * s[2]] as const,
    half: [(span(b.x) * s[0]) / 2, (span(b.y) * s[1]) / 2, (span(b.z) * s[2]) / 2] as const,
    s,
    mid,
  };
}

/** A grid with its second surface (a block compared), that one see-through and in one color. */
function gridMeshes(shape: Extract<Shape, { kind: 'grid' }>, map: ReturnType<typeof scaler>, tint?: Tint) {
  const group = gridMesh(shape, map, undefined, tint);
  if (shape.second) group.add(gridMesh({ ...shape, z: shape.second, tone: shape.second, second: undefined }, map, 0x4b9ff0));
  return group;
}

function gridMesh(shape: Extract<Shape, { kind: 'grid' }>, map: ReturnType<typeof scaler>, solid?: number, tint?: Tint) {
  const { nu, nv } = shape;
  const pos = new Float32Array(nu * nv * 3), col = new Float32Array(nu * nv * 3);
  for (let k = 0; k < nu * nv; k++) {
    const ok = Number.isFinite(shape.z[k]);
    const p = ok ? map.at(shape.x[k], shape.y[k], shape.z[k]) : [0, 0, 0];
    pos.set(p, k * 3);
    col.set(shape.phase ? phaseColor(shape.tone[k]) : tint ? tint(shape.tone[k]) : heatColor(unit(shape.tone[k], shape.tones)), k * 3);
  }
  const index: number[] = [];
  const ok = (k: number) => Number.isFinite(shape.z[k]);
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1;
      if (ok(a) && ok(b) && ok(d)) index.push(a, b, d);
      if (ok(a) && ok(d) && ok(c)) index.push(a, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(
      geo,
      solid === undefined
        ? new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75, metalness: 0 })
        : new THREE.MeshStandardMaterial({ color: solid, side: THREE.DoubleSide, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.45, depthWrite: false }),
    ),
  );
  // A light wire every few lines, so the shape reads when it is turned.
  const step = Math.max(1, Math.round(Math.max(nu, nv) / 16));
  const lines: number[] = [];
  const push = (a: number, b: number) => ok(a) && ok(b) && lines.push(...pos.slice(a * 3, a * 3 + 3), ...pos.slice(b * 3, b * 3 + 3));
  for (let j = 0; j < nv; j += step) for (let i = 0; i < nu - 1; i++) push(j * nu + i, j * nu + i + 1);
  for (let i = 0; i < nu; i += step) for (let j = 0; j < nv - 1; j++) push(j * nu + i, (j + 1) * nu + i);
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 })));
  return group;
}

function pointsMesh(shape: Extract<Shape, { kind: 'points' }>, map: ReturnType<typeof scaler>) {
  const n = shape.x.length;
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 14, 10), new THREE.MeshStandardMaterial({ roughness: 0.5 }), Math.max(1, n));
  mesh.count = n;
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, y, z] = map.at(shape.x[i], shape.y[i], shape.z[i]);
    const s = shape.size[i];
    m.makeScale(s, s, s).setPosition(x, y, z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setRGB(...heatColor(unit(shape.tone[i], shape.tones))));
  }
  return mesh;
}

function barsMesh(shape: Extract<Shape, { kind: 'bars' }>, map: ReturnType<typeof scaler>, tint?: Tint) {
  const { rows, cols } = shape;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6 }), rows * cols);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  let n = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const h = shape.heights[j * cols + i];
      if (!Number.isFinite(h) || h === 0) continue;
      // Column i at x = i + 1; the first row at the back (largest y).
      const [x, y, z0] = map.at(i + 1, rows - j, 0);
      const [, , z1] = map.at(i + 1, rows - j, h);
      const w = 0.8 * map.s[0], d = 0.8 * map.s[1];
      m.makeScale(w, d, Math.max(1e-4, Math.abs(z1 - z0))).setPosition(x, y, (z0 + z1) / 2);
      mesh.setMatrixAt(n, m);
      if (shape.heat) c.setRGB(...(tint ? tint(h) : heatColor(unit(h, shape.tones))));
      else c.setHex(ROW_COLORS[j % ROW_COLORS.length]);
      mesh.setColorAt(n, c);
      n++;
    }
  mesh.count = n;
  return mesh;
}

/** A name or a number pinned to a point of the drawing (it follows it as the view turns). */
interface Label {
  at: THREE.Vector3;
  text: string;
  kind: 'axis' | 'tick' | 'cat';
}

const short = (v: number) => {
  const a = Math.abs(v);
  const d = a === 0 || !Number.isFinite(a) ? 0 : Math.max(0, Math.min(3, 2 - Math.floor(Math.log10(a))));
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: d }).format(v);
};

/** The labels of a shape: the axes with their ends, or the rows and columns of the bars. */
function labelsOf(shape: Shape, map: ReturnType<typeof scaler>): Label[] {
  const [hx, hy, hz] = map.half;
  const out: Label[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const pad = 0.14;
  if (shape.kind === 'bars') {
    shape.colNames?.forEach((name, i) => {
      if (!name) return;
      const [x] = map.at(i + 1, 1, 0);
      out.push({ at: v(x, -hy - pad, -hz), text: name, kind: 'cat' });
    });
    shape.rowNames?.forEach((name, j) => {
      if (!name) return;
      const [, y] = map.at(1, shape.rows - j, 0);
      out.push({ at: v(hx + pad, y, -hz), text: name, kind: 'cat' });
    });
  } else {
    // x along the front edge, y along the right one. The two meet at a corner, so y's numbers
    // stand farther out: the end of one never writes over the start of the other.
    const [nx, ny] = shape.labels;
    out.push({ at: v(0, -hy - 2 * pad, -hz), text: nx, kind: 'axis' });
    out.push({ at: v(-hx, -hy - pad, -hz), text: short(shape.bounds.x[0]), kind: 'tick' });
    out.push({ at: v(hx, -hy - pad, -hz), text: short(shape.bounds.x[1]), kind: 'tick' });
    out.push({ at: v(hx + 4 * pad, 0, -hz), text: ny, kind: 'axis' });
    out.push({ at: v(hx + 2.5 * pad, -hy, -hz), text: short(shape.bounds.y[0]), kind: 'tick' });
    out.push({ at: v(hx + 2.5 * pad, hy, -hz), text: short(shape.bounds.y[1]), kind: 'tick' });
  }
  // The height on the front left edge (the labels are drawn over everything, so an edge at the
  // back would put them on the shape), out to the left of x's first number.
  const nz = shape.labels[2];
  if (nz) {
    out.push({ at: v(-hx - 4 * pad, -hy, 0), text: nz, kind: 'axis' });
    out.push({ at: v(-hx - 2.5 * pad, -hy, -hz), text: short(shape.bounds.z[0]), kind: 'tick' });
    out.push({ at: v(-hx - 2.5 * pad, -hy, hz), text: short(shape.bounds.z[1]), kind: 'tick' });
  }
  return out.filter((l) => l.text);
}

export interface SceneHandle {
  reset(): void;
}

/** The sheet's own color scale for the values (see model/condFormat.ts), as 0–1 RGB. */
export type Tint = (v: number) => [number, number, number];

export default function View3DScene({ shape, equal, dark, resetKey, tint }: { shape: Shape; equal: boolean; dark: boolean; resetKey: number; tint?: Tint }) {
  const host = useRef<HTMLDivElement>(null);
  const three = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; content: THREE.Group; draw(): void } | null>(null);
  const labelBox = useRef<HTMLDivElement>(null);
  const labels = useRef<Label[]>([]);
  const [failed, setFailed] = useState(false);
  const [hint, pokeHint] = useWheelHint();

  // The renderer, camera and controls: once.
  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      // No preserveDrawingBuffer: keeping each frame costs a read of the GPU every time it draws.
      // A picture of the view (A la hoja) draws it with renderNow() and reads it right away.
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(3.1, -3.6, 2.6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(2, -3, 5);
    scene.add(sun);
    const content = new THREE.Group();
    scene.add(content);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.saveState();
    // Ctrl (⌘) + wheel zooms; the wheel alone scrolls the panel, with a notice of how to zoom.
    // Seen first (capture), before the controls' own listener on the canvas.
    const gate = (e: WheelEvent) => {
      controls.enableZoom = wheelZooms(e);
      if (!controls.enableZoom) pokeHint();
    };
    el.addEventListener('wheel', gate, { capture: true });
    let frame = 0;
    const place = () => {
      const box = labelBox.current;
      if (!box) return;
      const w = el.clientWidth, h = el.clientHeight;
      const list = labels.current;
      while (box.children.length > list.length) box.lastChild!.remove();
      while (box.children.length < list.length) box.appendChild(document.createElement('span'));
      const p = new THREE.Vector3();
      list.forEach((l, i) => {
        const span = box.children[i] as HTMLElement;
        p.copy(l.at).applyMatrix4(content.matrixWorld).project(camera);
        span.className = `v3-label v3-${l.kind}`;
        span.textContent = l.text;
        span.style.display = p.z > 1 ? 'none' : '';
        span.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -50%)`;
      });
    };
    const draw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        renderer.render(scene, camera);
        place();
      });
    };
    controls.addEventListener('change', draw);
    (renderer.domElement as HTMLCanvasElement & { renderNow?(): void }).renderNow = () => renderer.render(scene, camera);
    const fit = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      draw();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    three.current = { renderer, scene, camera, controls, content, draw };
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', gate, { capture: true });
      cancelAnimationFrame(frame);
      controls.dispose();
      dispose(content);
      renderer.dispose();
      renderer.domElement.remove();
      three.current = null;
    };
  }, []);

  useEffect(() => {
    const t = three.current;
    if (!t) return;
    t.scene.background = new THREE.Color(dark ? 0x161b22 : 0xf4f6f8);
    t.draw();
  }, [dark]);

  useEffect(() => {
    const t = three.current;
    if (!t) return;
    t.controls.reset();
    t.draw();
  }, [resetKey]);

  // The shape: rebuilt each time the sheet changes (a slider moving, a value typed).
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    dispose(t.content);
    t.content.clear();
    const map = scaler(shape.bounds, equal);
    t.content.add(shape.kind === 'grid' ? gridMeshes(shape, map, tint) : shape.kind === 'points' ? pointsMesh(shape, map) : barsMesh(shape, map, tint));
    // The box around it, and its floor.
    const [hx, hy, hz] = map.half;
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * hx, 2 * hy, 2 * hz)), new THREE.LineBasicMaterial({ color: dark ? 0x6b7684 : 0x9aa5b1 }));
    t.content.add(box);
    const floor = new THREE.GridHelper(2, 10, dark ? 0x3a4350 : 0xc9d1da, dark ? 0x2a313b : 0xdde3ea);
    floor.rotation.x = Math.PI / 2;
    floor.scale.set(hx, 1, hy);
    floor.position.z = -hz;
    t.content.add(floor);
    labels.current = labelsOf(shape, map);
    t.draw();
  }, [shape, equal, dark, tint]);

  /** The keyboard: arrows turn it, + and − bring it closer or farther, 0 goes back to the start. */
  const keys = (e: ReactKeyboardEvent) => {
    const t = three.current;
    if (!t) return;
    const { camera, controls } = t;
    const offset = camera.position.clone().sub(controls.target);
    const step = Math.PI / 18;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') offset.applyAxisAngle(new THREE.Vector3(0, 0, 1), e.key === 'ArrowLeft' ? -step : step);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const side = new THREE.Vector3().crossVectors(offset, camera.up).normalize();
      const next = offset.clone().applyAxisAngle(side, e.key === 'ArrowUp' ? step : -step);
      // Not over the top or under the floor: the view would flip.
      if (Math.abs(next.clone().normalize().z) < 0.98) offset.copy(next);
    } else if (e.key === '+' || e.key === '=') offset.multiplyScalar(0.88);
    else if (e.key === '-') offset.multiplyScalar(1 / 0.88);
    else if (e.key === '0') {
      controls.reset();
      t.draw();
      e.preventDefault();
      return;
    } else return;
    e.preventDefault();
    camera.position.copy(controls.target).add(offset);
    controls.update();
    t.draw();
  };

  if (failed) return <div className="v3-error">Este navegador no puede dibujar en 3D (WebGL no está disponible).</div>;
  return (
    <div
      ref={host}
      className="v3-scene"
      data-testid="v3-scene"
      tabIndex={0}
      role="application"
      aria-roledescription="vista 3D"
      aria-label="Vista 3D: con las flechas gira, con + y − se acerca o se aleja, con 0 vuelve al principio"
      onKeyDown={keys}
    >
      <div ref={labelBox} className="v3-labels" aria-hidden="true" />
      <WheelHint shown={hint} />
    </div>
  );
}

function dispose(group: THREE.Object3D) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}
