// Punto de entrada para las apps que usan el motor.
// Estilos: importar también 'motor-esquemas/estilos' (notación, tarjetas y panel).

export * from './notacion/arbol';
export { CONVENCIONES, eleccionesPorDefecto, expandir, type Convencion, type Elecciones } from './notacion/convenciones';
export { FUENTES, cargarFuente, type FuenteMat } from './notacion/fuentes';
export { escribirNumero, FORMATO_AR, type FormatoNumero } from './notacion/numeros';
export { dibujar } from './notacion/render';
export * from './config/configuracion';
export { crearPanel, type OpcionesPanel, type Panel } from './config/panel';
export { crearEscena, type Dato, type DatosEscena, type Escena, type OpcionesEscena } from './tarjeta/escena';
export { crearTarjeta, acomodarTitulo, dibujarJuntas, type DatosTarjeta, type Modo } from './tarjeta/tarjeta';
export { crearGrafico, ejesValidos, valoresCurvas, type DatosGrafico, type Ejes, type Grafico, type SalidaGrafico, type VariableGrafico, type PropiedadesGrafico, PROPIEDADES_GRAFICO } from './grafico/grafico';
export { abrirMenu, cerrarMenu, conMenu, type ItemMenu, type SeccionMenu } from './menu/menu';
export { proceso, aNumero, type Proceso } from './calculo/pasos';
export { armarHoja, imprimir, type Hoja } from './exportar/pdf';
export { conVuelta, estadoActual, estadoFinal, tunel, type DatosMarco, type EstadoMarco } from './tarjeta/marco';
export { crearEditor, type Editor, type OpcionesEditor } from './editor/editor';
export { aEscena, coloresDe, type NodoEditor, type Programa } from './editor/programa';
export { leerFormula, ErrorFormula } from './editor/formula';
export { revisar, type Problema } from './tarjeta/revision';
export { encimados, zonasCargadas, cruces, revisarCables, cablesBajoNodos, quiebresDe, paralelasCercanas, puntasTorcidas, ANGULO_MINIMO, type CableMuestreado, type ZonaCargada } from './tarjeta/reglas-cables';
export { escenaDesdeCells, nodoDesdeCells, simboloCells, referenciasCells, celdasDeRango, type CeldaCells, type EsquemaCells, type NodoCells, type Nombrador } from './adaptadores/cells';
// para enseñar: datos que se arrastran, oscilador, dependencias
export { acotar, crearOscilador, dependientes, faseDe, marcarUsos, MODOS_OSCILADOR, valorOscilante, vecinos } from './tarjeta/ensenar';
export type { Ajuste, ModoOscilador, OpcionesOscilador, Oscilador } from './tarjeta/ensenar';
