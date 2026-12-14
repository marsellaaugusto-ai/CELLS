import { EXAMPLES } from '../examples';
import type { PanelProps } from './Panels';
import { ShortcutsCard } from './ShortcutsCard';
import { Card } from './ui';

/**
 * The Guía panel: examples to open and step-by-step instructions for a student meeting Cells
 * for the first time. Plain content; the examples themselves live in src/examples/.
 */
export function GuidePanel(p: PanelProps) {
  return (
    <>
      <Card title="Ejemplos para abrir">
        <p>Cada ejemplo se abre como un libro nuevo. Podés cambiar todo: tus cambios se guardan y el ejemplo original sigue acá.</p>
        <div className="guide-examples">
          <div className="guide-example guide-blank">
            <div>
              <span className="guide-tag">Nuevo</span>
              <b>Página en blanco</b>
              <p>Un libro vacío, para empezar de cero.</p>
            </div>
            <button type="button" className="pill" onClick={p.newBook}>
              Crear
            </button>
          </div>
          {EXAMPLES.map((ex) => (
            <div key={ex.id} className="guide-example">
              <div>
                <span className="guide-tag">{ex.subject}</span>
                <b>{ex.title}</b>
                <p>{ex.about}</p>
              </div>
              <button type="button" className="pill" onClick={() => void ex.build().then(p.openExample)}>
                Abrir
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Primeros pasos">
        <ol className="guide-steps">
          <li>
            <b>Abrí un ejemplo</b> de la lista de arriba, o empezá de cero con <i>Página en blanco</i>.
          </li>
          <li>
            <b>Hacé clic en una celda con fórmula.</b> Arriba aparece la fórmula. Con el botón <b>∑ Notación</b> la ves escrita como
            ecuación, y si dejás el mouse quieto sobre una celda aparece en un globo.
          </li>
          <li>
            <b>Elegí el nivel de la notación:</b>
            <ul>
              <li><i>Celdas</i>: la fórmula con direcciones (E3 = C3 · D3).</li>
              <li><i>Nombres</i>: con nombres de variables e índices (Total<sub>i</sub> = Cantidad<sub>i</sub> · Precio<sub>i</sub>).</li>
              <li><i>Matemática</i>: lo que la fórmula aproxima (∇²T ≈ 0, dT/dt, ∫…). Siempre dice «≈ interpretado».</li>
            </ul>
          </li>
          <li>
            <b>Por nombre o por celda:</b> mostrá las variables con su nombre o con su columna (C<sub>i</sub>), para ubicarlas en la hoja.
            Pasá el mouse por un símbolo para ver sus celdas; con clic derecho le cambiás el nombre.
          </li>
          <li>
            <b>Abrí el modo Ecuación</b> (barra de la izquierda) para ver el esquema: cada fórmula es una tarjeta y las flechas
            muestran qué alimenta a qué. <b>Seleccioná un rango</b> para ver todas sus ecuaciones juntas y cómo se relacionan.
          </li>
          <li>
            <b>En el esquema, arrastrá un número</b> para ver cómo cambia el resultado. Con clic derecho agregás un gráfico.
          </li>
          <li>
            <b>Fórmulas en bucle</b> (una placa donde cada celda es el promedio de sus vecinas) se resuelven iterando. Abajo a la
            derecha ves cuántas celdas están en bucle y si convergió; si no, tocá «Seguir iterando». Se configura en <i>Datos</i>.
          </li>
          <li>
            <b>Revisá tu planilla:</b> en <i>Ecuación → Revisar la planilla</i> Cells busca errores comunes, y en la notación
            marca en rojo las celdas que rompen el patrón de una fórmula copiada.
          </li>
        </ol>
      </Card>

      <Card title="Cómo escribir fórmulas">
        <ul className="guide-steps">
          <li>Empezá con <span className="mono">=</span>. Podés usar nombres en español (SUMA, SI, ES.PRIMO) o en inglés.</li>
          <li>Separá los argumentos con <span className="mono">;</span> y usá punto para los decimales dentro de una fórmula.</li>
          <li>
            <span className="mono">$C$5</span> es una referencia fija: no cambia al copiar la fórmula. <span className="mono">C5</span> se
            corre con la copia. Así se arma un campo: la misma fórmula en todas las celdas, cada una con sus vecinas.
          </li>
          <li>El panel <i>Fórmulas</i> tiene las funciones por tema: básicas, aritmética y teoría de números, y matrices.</li>
          <li>Para pintar un campo como mapa de calor: <i>Formato → Formato condicional</i> (escalas perceptuales, divergentes con centro, bandas y reglas).</li>
        </ul>
      </Card>

      <ShortcutsCard />

      <Card title="Para docentes">
        <p>
          Los ejemplos son planillas comunes: se pueden modificar, exportar a Excel (.xlsx) o PDF desde <i>Archivo</i>, y compartir desde
          <i> Compartir</i>, donde también se arman ejercicios para alumnos. El esquema de ecuaciones se exporta en PDF o PNG para un apunte.
        </p>
      </Card>
    </>
  );
}
