// Punto de entrada para las apps que usan el motor.
// Estilos: importar también 'motor-esquemas/estilos' (notación, tarjetas y panel).

export * from './notacion/arbol';
export { CONVENCIONES, eleccionesPorDefecto, expandir, type Convencion, type Elecciones } from './notacion/convenciones';
export { FUENTES, cargarFuente, type FuenteMat } from './notacion/fuentes';
export { escribirNumero, FORMATO_AR, type FormatoNumero } from './notacion/numeros';
export { dibujar } from './notacion/render';
export * from './config/configuracion';
export { crearPanel, type OpcionesPanel, type Panel } from './config/panel';
export { crearEscena, type Dato, type DatosEscena, type Escena, type FacetaGrupo, type NodoSalida, type OpcionesEscena, type PosicionNodo } from './tarjeta/escena';
export { crearTarjeta, acomodarTitulo, dibujarJuntas, type DatosTarjeta, type Modo } from './tarjeta/tarjeta';
export { conMuestras } from './grafico/muestras';
export { crearGrafico, ejesValidos, valoresCurvas, type DatosGrafico, type Ejes, type Grafico, type SalidaGrafico, type VariableGrafico, type PropiedadesGrafico, type RecorridoGrafico, PROPIEDADES_GRAFICO } from './grafico/grafico';
export { abrirMenu, cerrarMenu, conMenu, type ItemMenu, type SeccionMenu } from './menu/menu';
export { proceso, aNumero, type Proceso } from './calculo/pasos';
export { armarHoja, imprimir, type Hoja } from './exportar/pdf';
export { conVuelta, elementoDe, estadoActual, estadoFinal, historial, posicionDe, resultadosDe, salidaMarco, tunel, vueltaActual, type DatosMarco, type EstadoMarco, type FaltaDeEstado } from './tarjeta/marco';
export { ejesDeRecorrido, ELEMENTO, graficoDeRecorrido, seriesDeMarco, VUELTA, type RecorridoMarco, type SerieMarco } from './tarjeta/recorrido';
export { crearEditor, type AgregadosEditor, type Editor, type EstadoEditor, type OpcionesEditor } from './editor/editor';
export { aEscena, coloresDe, MAXIMO_DE_VUELTAS, programaAJSON, programaDesdeJSON, renombrarEntrada, VERSION_PROGRAMA, type CalculoDeAfuera, type EntradaPrograma, type MarcoEditor, type NodoEditor, type Programa, type Resultado, type SalidaPrograma } from './editor/programa';
export { armarLectura, leerFormula, simboloEnLectura, ErrorFormula, type LecturaFormula, type MapaDeSimbolos } from './editor/formula';
export { revisar, type Problema } from './tarjeta/revision';
export { encimados, zonasCargadas, cruces, revisarCables, cablesBajoNodos, quiebresDe, paralelasCercanas, puntasTorcidas, ANGULO_MINIMO, type CableMuestreado, type ZonaCargada } from './tarjeta/reglas-cables';
export { complejoDeTexto, escenaDesdeCells, nodoDesdeCells, simboloCells, referenciasCells, celdasDeRango, type CeldaCells, type EsquemaCells, type NodoCells, type Nombrador, type OpcionesTraduccion } from './adaptadores/cells';
// para enseñar: datos que se arrastran, oscilador, dependencias
export { acotar, crearOscilador, dependientes, faseDe, marcarUsos, MODOS_OSCILADOR, valorOscilante, vecinos } from './tarjeta/ensenar';
export type { Ajuste, ModoOscilador, OpcionesOscilador, Oscilador } from './tarjeta/ensenar';
// valores: vectores, matrices y complejos; casos que se resuelven
export { arbolDeValor, esArreglo, esComplejo, esFraccion, fraccionCorta, partesDeComplejo, textoDeDimension, textoDeFraccion, vistaCompacta, type Complejo, type Elemento, type Fraccion, type Lista, type Tabla, type Matriz, type Valor, type Vector } from './tarjeta/valores';
export { evaluarCasos, type RamasEvaluadas } from './calculo/pasos';
export { esValorUtil, valorGeneral, type ValorCalculo } from './calculo/general';
