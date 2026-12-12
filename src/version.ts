// The app's version, shown at the bottom of the screen. It goes up with each important change
// (a new feature), not with bug fixes: the newest entry of CHANGES is the version running now.
// package.json carries the same number (checked by version.test.ts).

export interface Release {
  version: string;
  date: string;
  /** What it brought, in a line or two. */
  what: string;
}

export const CHANGES: Release[] = [
  { version: '3.3', date: '2026-12-12', what: 'Las herramientas se ven mientras trabajan: lo copiado o cortado queda con un borde que corre hasta Esc o el pegado, y la brocha marca de dónde copia el formato. Al escribir una fórmula, cada referencia se marca en la hoja con su color, y un clic, un arrastre o las flechas (Mayús para estirar) escriben las celdas señaladas. La barra de fórmulas muestra lo que se escribe en la celda, y la celda se estira si el texto es largo. Buscar ilumina todos los resultados.' },
  { version: '3.2', date: '2026-12-12', what: 'Libros enlazados: =ENLACE("Dólar"; "dolar_blue") trae una celda, un rango o un nombre de otro de tus libros y se actualiza solo cuando ese libro cambia (al instante en otra pestaña). Para nombrar una celda, escribí el nombre en el cuadro de nombre. Datos → Libros enlazados arma la fórmula, muestra de qué libro vino cada valor y cuándo, lo lee de nuevo o lo congela.' },
  { version: '3.1', date: '2026-12-12', what: 'Selección como en Excel: cada bloque seleccionado se ve con su marco, también sobre celdas con color; Ctrl+clic sobre una celda ya seleccionada la quita; Ctrl+clic y Mayús+clic en las letras y los números de fila; el cuadro de nombre muestra todos los bloques y selecciona lo que escribas (B2:D10, C:E, 3:5, varios con comas o un nombre); F8 para extender sin mantener Mayús y Mayús+F8 (o el menú, en el celular) para agregar bloques sin Ctrl; Mayús+Retroceso y Ctrl+punto.' },
  { version: '3.0', date: '2026-12-11', what: 'Datos de afuera: COTIZACION trae el dólar (oficial, blue, MEP, CCL, mayorista, cripto, tarjeta), el euro y otras monedas, la inflación y el riesgo país, de hoy o de una fecha, y se actualiza solo. Datos → Fuentes muestra de dónde vino cada valor y cuándo, lo trae de nuevo o lo congela; los valores quedan guardados en el libro y viajan a Excel como valor con una nota.' },
  { version: '2.9', date: '2026-12-11', what: 'Edición como en Excel: seleccionar bloques separados con Ctrl+clic y, en el celular, estirar la selección con sus manijas; mover un bloque arrastrando su borde; bordes, copiar formato (brocha), borrar solo el formato, Autosuma (Alt+=), pegar solo valores (Ctrl+Mayús+V), solo el formato o transpuesto, ocultar y mostrar filas y columnas, buscar y reemplazar (Ctrl+F, Ctrl+H), quitar duplicados y texto en columnas (Datos), Insertar función (botón fx, Mayús+F3) con el resultado a la vista, y cambiar el ancho de las columnas y el alto de las filas arrastrando su borde (doble clic lo ajusta al contenido).' },
  { version: '2.8', date: '2026-12-11', what: 'Panel derecho con los gráficos 2D, los lienzos y las vistas 3D, que se colapsa como el izquierdo. «A la hoja»: gráficos, lienzos, vistas 3D y el esquema quedan en la hoja como imágenes y viajan a Excel. Finanzas: más de 30 funciones (bonos y letras, TIRM, DVS, RECUPERO, INDICE.RENTABILIDAD, TASA.REAL…), gráficos de cascada y de flujo de fondos, tabla de sensibilidad (Explorar) y el ejemplo «Finanzas».' },
  { version: '2.7', date: '2026-12-08', what: 'Zeta de Riemann: funciones ZETA, L.DIRICHLET, Z.HARDY e IM.GAMMA; relieve 3D de una f(z) compleja (altura ln|f|, color el argumento). Lienzos de espacios vectoriales: combinación lineal, cambio de base, núcleo e imagen, de I a A, autovectores y Gram–Schmidt paso a paso. Ejemplos «Zeta de Riemann» y «Espacios vectoriales».' },
  { version: '2.6', date: '2026-12-08', what: 'Vista 3D (Explorar): superficies z = f(x, y) y paramétricas, el relieve de un bloque de la hoja, nubes de puntos con hasta seis variables (el tiempo en un deslizador) y barras 3D con mapa de calor; se giran y se acercan con el mouse y siguen a la hoja. Ejemplo nuevo «Vistas en 3D».' },
  { version: '2.5', date: '2026-12-07', what: 'Los paneles en el orden del trabajo, con una línea que dice para qué es cada uno; paneles nuevos Explorar (deslizadores, buscar objetivo) y Enseñar (grupos, ejercicios); una bienvenida la primera vez; ejemplos con números más grandes.' },
  { version: '2.4', date: '2026-12-07', what: 'Deslizadores en celdas: ida y vuelta, repetir o una vez, con un borde de color y una barra que avanza mientras corren; la placa con calor y un ejemplo nuevo de la barra que se calienta en el tiempo.' },
  { version: '2.3', date: '2026-12-07', what: 'Insertar y eliminar filas y columnas (las fórmulas de todo el libro siguen, como en Excel), menú de clic derecho, y seleccionar filas y columnas enteras con un clic en su número o su letra.' },
  { version: '2.2', date: '2026-12-07', what: 'Buscar objetivo (Datos): qué valor de un dato hace que una fórmula llegue a un número. AMORTIZACION: el cuadro de un préstamo (francés o alemán). Unidades también en la barra de notación.' },
  { version: '2.1', date: '2026-12-07', what: 'Funciones nuevas: TASA, TIR, TIR.NO.PER, PAGOINT, PAGOPRIN, NPER, amortizaciones (SLN, DB, DDB, SYD), FILTRAR, ORDENAR, UNICOS, PRUEBA.T, ESTIMACION.LINEAL, INTERPOLAR e INTERPOLAR.DOBLE.' },
  { version: '2.0', date: '2026-12-07', what: 'Unidades: los datos se escriben con su unidad («12 kN»), las fórmulas deducen la suya (kN·m) y se marcan los errores de dimensión o de escala; CONVERTIR entre unidades; viajan a Excel como formato de número.' },
  { version: '1.9', date: '2026-12-07', what: 'Celda activa como en Excel: queda donde empezó la selección, y Enter y Tab recorren el bloque seleccionado para cargar datos seguidos.' },
  { version: '1.8', date: '2026-12-07', what: 'Modo ejercicio (Guía): el docente marca las celdas de respuesta con tolerancia y pista; el alumno las completa y las comprueba sin ver la solución.' },
  { version: '1.7', date: '2026-12-07', what: 'Grupos: bloques de celdas protegidos de cambios sin querer que siguen calculando; se abren con doble clic → Editar grupo.' },
  { version: '1.6', date: '2026-12-07', what: 'Historial de versiones del libro (Archivo): automáticas mientras editás y con nombre; compararlas con ahora, volver a una (se deshace con Ctrl+Z) o abrirla como copia.' },
  { version: '1.5', date: '2026-12-07', what: 'Tamaño de toda la app (Vista), encabezado con el archivo, la fecha y la hora, y número de versión con sus novedades.' },
  { version: '1.4', date: '2026-12-07', what: 'Zoom y teclado como Excel y Google Sheets (10 % a 400 %, RePág por pantalla, Ctrl+A por bloque); hojas de hasta 1.048.576 filas y 16.384 columnas.' },
  { version: '1.3', date: '2026-12-07', what: 'Buscador con Ctrl+K: acciones, paneles, hojas, lienzos, ejemplos, funciones y celdas.' },
  { version: '1.2', date: '2026-12-07', what: 'Autocompletar fórmulas, con los argumentos de cada función en español.' },
  { version: '1.1', date: '2026-12-07', what: 'Álgebra lineal II: Gauss paso a paso, LU, QR, Cholesky, SVD, mínimos cuadrados, vectores y Aᵏx.' },
  { version: '1.0', date: '2026-12-07', what: 'Hoja con fórmulas en español, notación matemática, esquema de ecuaciones, lienzos de funciones, cálculo, complejos, Excel, nube y edición en vivo.' },
];

export const APP_VERSION = CHANGES[0].version;
