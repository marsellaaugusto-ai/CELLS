# Cells

Hoja de cálculo online, con fórmulas en español y sincronización con otras apps.

## Qué hace hoy

- Hoja editable con selección, arrastre, copiar/cortar/pegar (compatible con Excel y Google Sheets) y deshacer/rehacer.
  Al copiar una fórmula sus referencias relativas se corren (`=A1+1` una fila más abajo es `=A2+1`; las con `$` quedan),
  un bloque pegado sobre una selección más grande se repite, y cortar mueve las celdas.
- **Rellenar** con el cuadradito de la esquina de la selección (o Ctrl+D hacia abajo, Ctrl+R a la derecha): copia las
  fórmulas corriéndolas y sigue las series de números (1, 3 → 5, 7…).
- Mientras se escribe una fórmula, un clic en otra celda escribe su dirección (`=` clic `+` clic). Teclado como en Excel:
  Ctrl+flechas salta al borde de los datos, Inicio/Fin, Ctrl+Inicio (a la primera celda después de lo fijado)/Ctrl+Fin,
  RePág/AvPág de a una pantalla (Alt+RePág/AvPág hacia los costados), Ctrl+A (primero el bloque de datos, después
  toda la hoja), Mayús+Espacio (la fila), Ctrl+Espacio (la columna), Ctrl+Retroceso (vuelve a mostrar la celda
  activa), Ctrl+AvPág/RePág o Alt+↓/↑ (hoja siguiente o anterior), Mayús+Enter y Mayús+Tab. AltGr escribe @, #, [ ]…
- **Celda activa y selección**, como en Excel: la celda activa es donde empezó la selección (Mayús+flechas o
  Mayús+clic agrandan el bloque sin moverla). Con un bloque seleccionado, Enter baja por cada columna y Tab avanza por
  cada fila, dando la vuelta, sin perder la selección: sirve para cargar un bloque de datos de corrido.
- Tamaño de hoja como Excel: hasta 1.048.576 filas y 16.384 columnas (A a XFD); «+ 50 filas» y «+ 10 columnas» al final.
- Hojas largas fluidas: solo se dibujan las filas a la vista.
- Más de 250 funciones. Acepta nombres en español (`SUMA`, `SI`, `BUSCARV`…) o en inglés, y `;` o `,` como separador.
  En las fórmulas en español la coma decimal vale como en Excel: `=REDONDEAR(2,345;2)`, `=A1*1,5`.
- **Autocompletar**: al escribir `=SU` aparecen las funciones que empiezan así, con sus argumentos en español
- **Buscar con Ctrl+K** (o el botón ⌕ Buscar): cualquier acción, panel, hoja, lienzo, ejemplo o función, escribiendo una parte del nombre; escribir una celda (`B12`, `Hoja2!C3`) va directo a ella
  (`SUMA(número1; [número2]; …)`); ↑ ↓ eligen, Tab o Enter la escriben. Dentro de una función se ve cuál argumento
  se está escribiendo. Funciona en la celda y en la barra de fórmula.
- Referencias a otras hojas (`'Hoja 2'!A1`) y errores explicados al pasar el mouse.
- **Cálculo iterativo**: las fórmulas que dependen de sí mismas (una placa donde cada temperatura es el
  promedio de sus vecinas) se resuelven iterando hasta que convergen, como en Excel. Se configura en
  *Datos*; abajo a la derecha se ve si convergió.
- **Aritmética y teoría de números**: `ES.PAR`, `ES.IMPAR`, `ES.PRIMO`, `ES.DIVISIBLE`, `FACTORIZAR`,
  `DIVISORES`, `M.C.D`, `M.C.M`, `PHI.EULER`, `POTENCIA.MOD` y más; matrices con `MMULT`, `MINVERSA` y `MDETERM`.
- **Matrices que se desbordan**, como en Excel 365: una fórmula que devuelve una matriz (`=MINVERSA(A1:C3)`,
  `=TRANSPONER(A1:C3)`, `=A1:C3*10`, `=A1:B2+D1:E2`) la escribe en las celdas de al lado. Si alguna está
  ocupada, la fórmula muestra `#SPILL!`. Al elegir una celda de la matriz se marca su contorno y la barra de
  fórmula muestra, en gris, la fórmula que la escribió.
- **Propiedades de matrices**: `RANGO.MATRIZ`, `NULIDAD`, `MDETERM`, `TRAZA`, `NORMA.MATRIZ`, `AUTOVALORES`
  (los complejos como `1+2i`), `AUTOVECTORES`, `POLI.CARACTERISTICO` y `POLI.MINIMAL` (coeficientes, o texto con
  `;VERDADERO`), `FORMA.JORDAN`, `SIGNATURA`, `ESCALONADA`, `NUCLEO`, `MPOTENCIA`, `MATRIZ.UNIDAD` y las preguntas
  `ES.SIMETRICA`, `ES.INVERTIBLE`, `ES.ORTOGONAL`, `ES.DIAGONALIZABLE`, `ES.DEF.POSITIVA`. Las matrices con nombre
  y las que escribe una fórmula se dibujan con corchetes de color y su nombre (se apagan en *Vista*).
- **Notación de matrices**: una matriz se escribe en negrita con su nombre (**A**⁻¹, **B**ᵀ, **K**⁻¹**F**), y la
  celda que desborda una matriz es la matriz entera (**x** = **A**⁻¹**b**). Una fila de una matriz leída por una
  fórmula copiada se lee B<sub>i,m</sub>. En *Ecuación*, «Toda la matriz» le pone nombre a la matriz de la celda.
- **Guía** (primer botón de la izquierda): instrucciones para estudiantes y ejemplos para abrir: placa con
  calor, conducto con un caño caliente, flujo de aire sobre un auto, cavidad con Navier–Stokes, puente
  reticulado por el método de rigidez (la cercha dibujada al costado, con el esfuerzo de cada barra y deslizadores para la carga y el nodo cargado), el método de Euler y una tabla de teoría de números.
- Formato: negrita, cursiva, alineación, moneda, porcentaje, decimales y color de celda.
- Varias hojas por libro (doble clic para renombrar, clic derecho para borrar).
- **Gráficos** como en Excel y Google Sheets: columnas, barras, líneas, área, dispersión (X-Y) y torta, con varias
  series, leyenda y valores al pasar el mouse. Se guardan en la hoja y se actualizan con los datos.
- **Barras de datos** y **escalas de color** (formato condicional): mapas de calor de un campo. Se leen de los archivos de Excel y vuelven a Excel.
- **Abrir y guardar archivos de Excel (.xlsx)** con fórmulas, formatos, celdas combinadas, notas,
  listas desplegables, filas fijas y rangos con nombre. Al abrir, un informe dice qué se trajo y
  qué no. Es también el camino desde y hacia Google Sheets.
- Importar y exportar CSV, exportar JSON.
- Los campos que guardan al salir (capas del lienzo, nombres de hoja y de libro, el editor de celda) guardan
  cuando se suelta el clic, así el botón que se aprieta siempre recibe su clic. Los avisos y preguntas son
  de la propia app: en la página publicada `alert()` y `confirm()` del navegador no funcionan.
- Guardado automático: en el navegador, o en la nube con login por email si configurás Supabase.
- **Edición en vivo**: varias personas en el mismo libro a la vez, viendo el cursor de cada una.
  Los cambios simultáneos se combinan sin pisarse y cada uno deshace solo lo suyo.
- En la nube: compartir por email y una API REST para que otras apps lean los libros.
- **Ecuación**: la fórmula de la celda elegida y las que la alimentan, dibujadas como ecuaciones
  enlazadas, con nombres tomados de los encabezados o de un diccionario de variables propio, y una
  revisión que busca defectos en toda la planilla.

## Interfaz y personalización (v4.25)

- **Paneles**: el encabezado de cada panel tiene un fondo suave de su color, y las secciones muestran la celda
  como etiqueta a la derecha del título. El panel derecho no se abre solo si el libro no tiene nada para mostrarle.
- **Barra de herramientas**: lo que no entra va al botón «⋯».
- **Clic derecho con submenús**: Pegar especial, Insertar, Eliminar, Ordenar y limpiar, Ver en 3D. Con el
  teclado, → abre un submenú y ← lo cierra.
- **Ventanas flotantes** (lienzos, gráficos): se abren en un lugar libre de la hoja, sin tapar los datos.
- **Números largos**: si un resultado no entra en la columna termina en «…»; el valor entero aparece al pasar el mouse.
- **Insignias**: al dejar el mouse 2 segundos sobre una insignia (la letra de una matriz, el candado, el
  desborde, el error) un globo explica qué es.
- **Esquema de Ecuación**: es una barra fina hasta que elegís una celda con fórmula. Ctrl o ⌘ + rueda acerca
  hacia el puntero, arrastrar el fondo lo mueve y doble clic vuelve al 100 %.
- **Programas**: los nodos muestran la fórmula entera, sin barras de desplazamiento.
- **Letras** (Vista → Fuente de las celdas): la letra de las celdas, la de los números (Monoespaciada por
  defecto, o Como el texto) y la de la app.

El detalle de cada cambio y dónde está el código: [docs/informe-v4.25.md](docs/informe-v4.25.md).

## Correrlo en tu computadora

```bash
npm install
npm run dev        # abre http://localhost:5173
npm test           # pruebas del motor de fórmulas
npm run e2e        # pruebas en el navegador: escribir, hacer clic, arrastrar, cada ejemplo (Playwright)
npm run build      # genera la versión publicable en dist/
```

`e2e/person.spec.ts` prueba la app «como una persona»: el recorrido completo de una tarea con el mouse (cargar datos,
escribir una fórmula señalando celdas, notación, esquema, buscar objetivo, un gráfico arrastrando sobre los datos,
descargar), en tema oscuro y claro y con la app al 80 % y al 125 %, y una tanda de clics al azar con semilla que no
tiene que dejar errores. En GitHub, cada prueba que falla deja un video y una traza (artefacto `e2e-resultados`).

## Guardar en la nube (gratis, opcional)

1. Creá un proyecto en [supabase.com](https://supabase.com) (el plan gratuito alcanza).
2. En **SQL Editor**, pegá y ejecutá el contenido de `supabase/schema.sql`.
3. En **Authentication → URL Configuration**, agregá la dirección donde publiques Cells a **Redirect URLs**.
4. Copiá `.env.example` como `.env` y completá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
   (están en **Project Settings → API**).

Sin estas variables, Cells funciona igual y guarda en el navegador.

## Edición en vivo

Usa [Yjs](https://github.com/yjs/yjs): cada libro es un documento compartido donde los cambios de
distintas personas se combinan solos.

- **Sin nube**: funciona entre pestañas del mismo navegador. Abrí la app en dos pestañas para probarlo.
- **Con nube**: entre personas y dispositivos, por Supabase Realtime. El dueño de un libro invita gente
  desde **Conectar → Compartir este libro**; la persona invitada entra con ese email y lo ve en su lista.
  Solo quien tiene acceso puede entrar al canal en vivo del libro.

Si ya habías ejecutado `supabase/schema.sql` antes, ejecutalo de nuevo: agrega lo necesario sin borrar datos.

## Excel y Google Sheets

- **Abrir**: Archivo → *Abrir archivo de Excel o CSV…*. Desde Google Sheets: Archivo → Descargar →
  Microsoft Excel (.xlsx), y abrir ese archivo en Cells.
- **Guardar**: Archivo → *Descargar .xlsx*. Para llevarlo a Google Sheets, subirlo a Google Drive y
  abrirlo con Hojas de cálculo de Google.

El detalle de qué se conserva está en [`docs/relevamiento-y-hoja-de-ruta.md`](docs/relevamiento-y-hoja-de-ruta.md).

## Notación: la fórmula escrita como matemática

El botón **∑ Notación**, a la derecha de la barra de fórmulas, muestra la fórmula de la celda
elegida como una ecuación. Tiene tres niveles:

- **Celdas**: la fórmula tal cual, con direcciones (`E3 = C3 · D3`).
- **Nombres**: con nombres de variables (`Total_i = Cantidad_i · Precio_i`). Con **Variables:
  Por celda** se ven las columnas de Excel con los mismos índices (`E_i = C_i · D_i`).
- **Matemática**: lo que aproxima una fórmula copiada, marcado «≈ interpretado» y con la
  fórmula de las celdas debajo. Reconoce:
  - la ecuación de Laplace (∇²T ≈ 0);
  - derivadas primeras y segundas por diferencias finitas, y dY/dX entre dos columnas;
  - el paso de Euler (dS/dt ≈ F);
  - integrales por trapecios o rectángulos;
  - sumas acumuladas.

  Si no reconoce nada, lo dice y muestra la fórmula con nombres.

Si la fórmula está copiada en una columna, en una fila o en un bloque, se escribe una sola vez
con índices. `i` recorre las filas y `j` las columnas, como en álgebra de matrices.

Por ejemplo, en la pared de una chimenea cada temperatura es el promedio de sus cuatro
vecinas, y se escribe `T_{i,j} = (T_{i,j-1} + T_{i,j+1} + T_{i-1,j} + T_{i+1,j}) / 4`.
Una suma de una columna se escribe con Σ.

- **Nombres propuestos.** Los nombres que Cells lee de los encabezados aparecen subrayados con
  guiones hasta que los confirmás con **Confirmar todos**.
- **Cambiar un nombre.** Con **clic derecho** en un símbolo podés cambiarle el nombre a la
  columna, la fila, el bloque o la celda.
- **Ver de dónde sale.** Al pasar el mouse por un símbolo se marcan sus celdas en la hoja.
- **Celdas que rompen el patrón.** Una celda en medio de una fórmula copiada que tiene otra
  fórmula, o un número escrito a mano, se avisa y se marca en la hoja con un borde rojo.
- **Globo en la hoja.** Con la notación prendida, si dejás el mouse quieto sobre una celda
  aparece su ecuación.

## Ecuación: el mapa de variables y fórmulas

Elegí una celda con fórmula y abrí **Ecuación** en el menú lateral.

- **Automático, en cualquier archivo**: Cells lee las fórmulas, sigue de qué celdas depende cada una
  y dibuja el árbol como ecuaciones. Cada celda toma su nombre del encabezado más cercano
  (`b (m)` → *b*, `J=b*h3/12` → *J*); si no hay uno que sirva, usa la dirección (*E10*). Los datos se
  pueden arrastrar para probar otro valor sin tocar la hoja, y un clic en una ecuación lleva a su celda.
- **Manual**: en *Variable* escribís el símbolo (`J_alma`, `K_zt`, `alfa`…) y qué es, para esa
  celda o para toda la columna. Queda en el **diccionario de variables** del libro y manda sobre los
  encabezados.
- **Gráficos al lado, a elección**: clic derecho en una ecuación o en un dato del diagrama para ponerle un
  gráfico chico al lado. En una ecuación: cómo cambia su valor según el dato elegido, con su forma (lineal,
  ∝ x², ∝ x³, ∝ 1/x…), y si suma o promedia un rango (`SUMA(E2:E8)`), los datos de ese rango en barras. En un
  dato: cómo cambia el resultado final con ese dato. «Gráficos en todas» los muestra en todas a la vez; clic en
  un gráfico chico lo amplía en el **gráfico grande**, con ejes, rango ajustable y una lectura de su forma.
- **Flechas**: el orden de las fórmulas se busca para dejar la menor cantidad posible de cruces (la franja de
  arriba dice cuántos quedan). Para imprimir en blanco y negro, cada color de flecha puede tener su propio tipo
  de línea (continua, guiones, puntos…), elegido en el panel. «Imprimir» imprime solo el diagrama, en fondo blanco.
- **Exportar como PDF o PNG**, para mostrar que las celdas de un modelo funcionan: cada imagen lleva arriba la celda,
  su fórmula, el resultado y si todas las fórmulas del esquema calculan sin errores (✓ verde, ✗ rojo, con cuáles
  fallan), con fecha y hora. «PNG», arriba del diagrama, exporta el esquema en pantalla; clic derecho en una
  ecuación exporta solo esa. En el panel, «Varios a la vez» arma un PDF (resumen primero, después una página por
  esquema) o un ZIP de PNG con un `resumen.csv`, para los resultados de la hoja, las fórmulas de la selección o todas.
- **Zoom** en la hoja (10 % a 400 %, como Excel) y en el esquema: − / +, Ctrl + Alt + más/menos, Ctrl + rueda o
  pellizcar con dos dedos (lo que está bajo el puntero queda quieto); el porcentaje abre los tamaños de siempre, uno
  propio y «Ajustar a la selección»; el esquema tiene además «Ajustar» al ancho. El lienzo de Programas va de 25 %
  a 400 % de la misma forma, y su Gráfico se acerca con + / − o la rueda («Ver todo» lo vuelve a mostrar entero).
  En «Ver en R4» y «Editar en R4», clic derecho en un marco (o mantenerlo apretado, en una tablet) → **Gráfico del recorrido** lo muestra al lado del marco, y queda guardado con el programa. Tocar una vuelta ahí mueve «Recorrer».
- **Deslizadores** (clic derecho → Convertir en deslizador, o Datos → Deslizadores): el número de una celda se mueve
  entre un mínimo y un máximo, a mano (arrastrando su manija en el panel) o reproduciéndolo con ▶, en tres modos: ida y
  vuelta, repetir (vuelve al mínimo) o una vez (se detiene en el máximo). Su borde es una onda y, mientras corre, una
  barra cruza la celda. Todo lo que lo lee se recalcula en vivo; con «esperar al cálculo», cada paso espera a que el
  cálculo iterativo converja (la placa con calor). Mientras corre no se guarda cada paso: al pausar o al terminar, el
  valor queda en un paso que Ctrl+Z deshace. Ejemplos: la placa con calor y la barra que se calienta en el tiempo.
- **Filas y columnas**: un clic en su número o su letra las selecciona (Mayús o arrastrando, varias). Con clic derecho
  (o Ctrl + «+» / Ctrl + «−» con filas o columnas enteras elegidas) se insertan o eliminan: las fórmulas de todo el
  libro, los nombres, los gráficos, los lienzos, los grupos y las combinaciones siguen, como en Excel, y lo que
  apuntaba a algo eliminado queda #REF!. El menú de clic derecho también corta, copia, pega, borra, ordena, agrupa y
  abre el formato.
- **Finanzas, datos e interpolación**: PAGO, TASA, TIR, TIR.NO.PER, PAGOINT, PAGOPRIN, NPER, VNA.NO.PER,
  amortizaciones (SLN, DB, DDB, SYD), FILTRAR, ORDENAR y UNICOS (se desbordan), PRUEBA.T, ESTIMACION.LINEAL (con
  estadísticas), e INTERPOLAR / INTERPOLAR.DOBLE para tablas de normas. Todas con su nombre de Excel en español.
- **Buscar objetivo** (Datos, o Ctrl+K): qué valor tiene que tener un dato para que una fórmula llegue a un número
  (la altura de una viga para una tensión, la tasa de una cuota); escribe la respuesta en un paso que Ctrl+Z deshace.
- **AMORTIZACION(tasa; períodos; monto; "francés" o "alemán")**: el cuadro del préstamo, una fila por cuota.
- **Unidades** (Formato → Unidad, o escribiendo «12 kN»): el número queda igual y la unidad se muestra después.
  Las fórmulas deducen la suya (kN · m = kN·m, m / s = m/s) y Cells marca con ▲ naranja los errores: sumar magnitudes
  distintas (kN + m), la misma magnitud en otra escala (m + cm, cuyo número saldría mal) o el seno de una longitud.
  `=CONVERTIR(72;"km/h";"m/s")` pasa de una a otra (también °C, kgf, psi, kWh…), y una unidad compuesta se lee en la de
  su magnitud al pasar el mouse (0,054 kN·m/cm³ = 54 MPa). En Excel viajan como formato de número (`0.00 "kN"`).
  Un libro sin unidades no cambia en nada.
- **Modo ejercicio** (Guía): el docente resuelve la hoja, marca las celdas de respuesta (cada una con su tolerancia y
  una pista) y pasa a modo alumno: esas celdas quedan vacías y amarillas, el resto de la hoja protegido, y «Comprobar»
  marca ✓/✗ y el puntaje sin mostrar la solución (o corrige mientras se escribe). Cada respuesta se compara con lo
  que da la solución del docente aunque dependa de otra respuesta equivocada. Volver a modo docente puede pedir un
  PIN (evita accidentes; no es seguridad de examen: la solución viaja en el archivo).
- **Grupos** (Datos, o Ctrl+K «Agrupar»): un bloque de celdas protegido de cambios sin querer. Sigue calculando
  (recibe datos y devuelve resultados), pero escribir, borrar, pegar, rellenar, ordenar o dar formato sobre él no hace
  nada y avisa por qué. Doble clic sobre el grupo → «Editar grupo» lo abre; se cierra con Esc, «Cerrar grupo» o
  eligiendo una celda fuera de él. Útil para entregar una hoja a alumnos o a quien no la armó.
- **Historial de versiones** (Archivo): Cells guarda una versión sola al empezar a editar un libro y después como
  mucho una cada 10 minutos (se van raleando con el tiempo: todas las del día, una por hora en la semana, una por día
  antes); también se guardan con nombre. Cada una dice qué celdas cambiaron respecto de ahora y se puede volver a ella
  (en un paso que Ctrl+Z deshace) o abrirla como copia. Quedan en este navegador.
- **Tamaño de la app** (arriba a la derecha, junto a la fecha): 75 % a 125 %, o Automático, que la achica en pantallas angostas para que entren los
  paneles; se suma al zoom de la hoja.
- **Encabezado** con el nombre del archivo (clic para cambiarlo), la fecha y la hora; abajo a la derecha, la
  **versión** de Cells (clic: qué trajo cada una). Sube con cada cambio importante, no con arreglos (`src/version.ts`).
- **Paneles**: « en el título del panel lo oculta (› o la barra de la izquierda lo vuelven a abrir); la línea entre
  el panel y la hoja se arrastra para cambiar su ancho, y la de entre la hoja y el esquema, su alto. Doble clic las
  devuelve a su tamaño. El Esquema y el Programa tienen en su barra cuatro botones: pasarlo **abajo** de la hoja
  (horizontal) o a su **derecha** (vertical, con su ancho ajustable), **fijarlo** para que se vea también en los otros
  modos (por ejemplo, el programa al costado de la hoja y del esquema), abrirlo en una **ventana aparte** (otra
  pantalla; sigue siendo el mismo panel, en vivo) y **contraerlo** a su barra. El panel derecho (2D, Lienzos, 3D)
  también se abre en una ventana aparte con ⧉; ahí andan Ctrl+Z, Ctrl+Y, Ctrl+K y los menús de clic derecho.
  En una tablet o un celular, el mismo botón muestra el panel en **pantalla completa**.
  **Fijar celda** deja el Esquema en una celda mientras trabajás en otra; si el panel es angosto, sus botones van a «⋯».
- **Hoja grande**: cada hoja tiene 200 columnas (A a GR) y 1000 filas, y los libros más chicos se agrandan al
  abrirlos; solo se dibujan las filas y columnas a la vista, así una hoja grande sigue rápida.
- **Rellenar arrastrando**: el cuadrito de la esquina de la selección copia sus fórmulas a las celdas de al lado,
  ajustadas a cada lugar, con su formato, y sigue las series: números, meses, días de la semana, fechas, trimestres y
  textos con número (Año 1, Año 2…). Doble clic rellena hacia abajo hasta donde llegan los datos de al lado. Después,
  **Opciones de relleno** cambia lo escrito: copiar las celdas, rellenar serie, solo el formato o sin formato. En
  pantallas táctiles el «+» va sobre el borde de la selección, en el medio del lado derecho; las manijas redondas de
  las esquinas siguen sirviendo para seleccionar.
- **Carteles**: con el mouse quieto unos segundos sobre una herramienta, un cartel explica qué hace.
- **Revisar la planilla** busca: errores y la celda donde empiezan, fórmulas distintas a las de su
  columna, números escritos a mano entre fórmulas, constantes metidas dentro de fórmulas,
  referencias a celdas vacías, vínculos a otros archivos y fórmulas que Cells todavía no calcula.

El dibujo usa `motor-esquemas`, un motor propio (copiado en `src/vendor/motor-esquemas`): tarjetas con su ecuación, datos que se arrastran de costado y cables de colores, con dos pieles (Circuito y Plano técnico) en horizontal o vertical. Las funciones de cálculo (`DERIVADA`, `DERIVAR`, `INTEGRAR`, `EVALUAR`) se despliegan en un nodo propio, f(x) = …, alimentado por las celdas que nombra su texto. El orden de las filas sigue adaptado de FormulaDAG, de [wigglystuff](https://github.com/koaning/wigglystuff) (MIT, © Vincent D. Warmerdam): su aviso está en `THIRD_PARTY.md`.

## Lienzo de funciones

Un plano donde se dibujan, leyendo de la hoja:

- **y = f(x)**, **r = f(θ)** (polar), **paramétricas** (x(t), y(t)) e **implícitas** (x² + y² = 4). Se escriben como en papel: `2x`, `x²`, `sen(x)`, `raiz(x)`, `pi`, y celdas como `A1` o `$B$2`.
- **La cónica de una matriz 3×3** M: [x y 1]·M·[x y 1]ᵀ = 0, con su tipo (por Δ = det M y δ), centro, giro de los ejes, semiejes y ecuación reducida.
- **La transformación de una matriz 2×2** A: la cuadrícula del plano deformada, el cuadrado unidad (pasa a tener área |det A|), el círculo unidad convertido en elipse, las direcciones de los autovectores y Aî, Aĵ (las columnas), que se arrastran para cambiar la matriz. Al lado dice qué hace: rotación, reflexión, cizalla, escala, estiramiento según sus autovectores, o si aplasta el plano.
- **Un sistema de ecuaciones**: cada fila a b c es la recta a·x + b·y = c; se marca la solución y se lo clasifica por Rouché–Frobenius.
- **Números complejos** en el plano de Argand (ejes Re e Im): un rango con 3+2i, -i, 4… se dibuja como flechas desde 0, con su módulo, argumento, forma polar y CCR al lado; si son las raíces n-ésimas de un número se unen en su polígono regular. Arrastrar uno escribe a+bi en su celda.
- **Puntos** (un rango de dos columnas) y **vectores** (las columnas de una matriz de dos filas), con módulos, ángulo y det [u v]. Arrastrar un punto escribe en sus celdas; los que vienen de una fórmula no se mueven.
- **La hoja es la función**: una celda hace de x y otra da y; el lienzo recalcula la cadena de fórmulas para cada x.

- **Transformaciones del plano**: w = f(z), coordenadas curvilíneas o una matriz 2×2/3×3 deforman la cuadrícula (ver abajo).

Al lado de cada capa se leen sus datos en la parte visible: raíces, máximos y mínimos, dónde corta al eje y y dónde se cortan dos funciones; también se marcan en el dibujo. Se mueve arrastrando el fondo, se acerca con la rueda y con doble clic se ajusta a lo dibujado.

Se crea desde **Gráficos → Nuevo lienzo**: con una matriz 3×3 seleccionada abre su cónica; con una 2×2, su transformación; con filas de tres números, el sistema; con una de dos filas, sus vectores.

En la hoja también están **TIPO.CONICA**, **CENTRO.CONICA** y **CONICA.REDUCIDA** (de la matriz 3×3 de una cónica), y **CLASIFICAR.SISTEMA** y **RESOLVER.SISTEMA** (de A y b, o de la matriz ampliada [A | b]). Con **clic derecho** (o ⋯) se elige dónde verlo: **flotando** sobre la hoja, como **carta a la derecha**, en el **panel derecho** (se pliega y se ensancha como el izquierdo) o en una **pestaña** propia junto a las hojas. Los lienzos se guardan en la hoja; la parte del plano en vista y la posición de los flotantes son de cada persona.

## Números complejos

Se escriben como en Excel: `3+2i`, `1-i`, `-i`, `0.5-2j`. Funciones (nombres de Excel en español):

- **CCR** (coeficiente conjunto real): `CCR(a+bi) = a + b`, porque a + (bi)/i = a + b. Igual en los dos idiomas.
- **COMPLEJO**, **IM.REAL**, **IMAGINARIO**, **IM.ABS** (módulo), **IM.ANGULO** (argumento en radianes), **IM.CONJUGADA**.
- **IM.SUM**, **IM.SUSTR**, **IM.PRODUCT**, **IM.DIV**, **IM.POT** (De Moivre), **IM.RAIZ2**, **IM.EXP**, **IM.LN**, **IM.SENO**, **IM.COS**.
- Para el plano de Argand: **IM.RAICES**(z; n) da las n raíces en una columna (un polígono regular), **IM.POLAR** escribe r∠θ°, y **COMPLEJO.POLAR**(r; θ; [en grados]) vuelve a la forma binómica.

Un resultado sin parte imaginaria es un número (IM.POT("i";2) da −1), y los autovalores complejos de AUTOVALORES se escriben igual.

## Transformaciones del plano

Una capa **Transformación del plano** del lienzo dibuja cómo una transformación deforma la cuadrícula (u, v): las curvas u = cte y v = cte, sus nodos, y una **transición** (deslizador o ▶ Animar) que lleva el plano de su forma original a la transformada. Se da de tres maneras:

- **w = f(z)** con números complejos: `z^2`, `e^z`, `1/z`, `z + 1/z` (Joukowski), `conj(z)`, `(z - A1)/(z + A1)`… (z, i, x = Re z, y = Im z, funciones y celdas).
- **Coordenadas** x(u, v), y(u, v): vienen polares, parabólicas, elípticas y bipolares, o se escriben a mano.
- **Una matriz de la hoja**: 2×2 (lineal) o 3×3 en coordenadas homogéneas (afín o proyectiva).

Al lado se lee qué tipo de transformación es (holomorfa/conforme, ortogonal o no, con el peor ángulo), cuánto crecen las áreas (det J), dónde se pliega (f′(z) = 0) y, para cada punto de los **datos** de la hoja, dónde cae, su jacobiano (h_u, h_v, ángulo) o f′(z), y si su imagen forma una **terna pitagórica** (z² de un entero de Gauss). Con «los datos están en el plano de llegada» busca de dónde viene cada punto (por Newton) y dibuja las dos curvas coordenadas que pasan por él: así se leen las coordenadas parabólicas (σ, τ) de puntos (x, y). **Escribir los resultados en la hoja** los deja al lado de los datos, en un solo paso que se deshace con Ctrl+Z.

## Cálculo en el lienzo

Cinco capas del lienzo para ver el cálculo moverse. Cada parámetro es un campo (un número, una expresión como `pi/2` o una celda como `B5`) con un **deslizador**: muestra el cambio mientras se arrastra y lo guarda al soltar; si el parámetro es una celda, el deslizador escribe la celda y las fórmulas de la hoja la siguen. **▶** recorre el parámetro principal (h hacia 0, n hacia arriba).

- **Secante y tangente**: la secante por P y Q = P + h, la tangente en x₀ (punteada) y una tabla de pendientes con h = 1; 0,1; 0,01; 0,001 que muestra el límite.
- **Sumas de Riemann**: rectángulos por izquierda, derecha o punto medio, o trapecios, con la integral (Simpson adaptativo), el error y cuánto baja al duplicar n (÷2 o ÷4: el orden del método).
- **Polinomio de Taylor**: Pₙ alrededor de a escrito como polinomio, dónde aproxima con error < 0,01 y el radio de convergencia. Los coeficientes salen de la integral de Cauchy con números complejos (exactos para sen, e^x, 1/(1+x²)…).
- **Campo de pendientes y Euler**: y′ = F(x, y), los pasos de Euler desde (x₀, y₀), la solución con Runge–Kutta 4 y el error con h y con h/2.
- **Área en polares**: ½∫r² dθ y su aproximación con n sectores circulares.

El ejemplo **Cálculo** de la Guía tiene todo con sus parámetros en la hoja, y la hoja hace las mismas cuentas a su manera (la suma del punto medio en forma cerrada, Taylor término a término, la tabla de Euler, el área exacta).

## Álgebra lineal: Gauss, descomposiciones, vectores y Aᵏx

Funciones de la hoja (todas desbordan su resultado en las celdas de al lado):

- **Gauss paso a paso**: `=GAUSS.PASOS(A)` escribe cada operación de filas como en el pizarrón (`F₂ ← F₂ − 3·F₁`, `F₁ ↔ F₂`, `F₃ ← (1/2)·F₃`) con la matriz que deja; con `;VERDADERO` sigue hasta la escalonada reducida. `=GAUSS.PASO(A; k)` es la matriz después de k operaciones y `=GAUSS.OPERACION(A; k)` dice cuál fue.
- **Descomposiciones**: `=LU(A)` (y `;"U"`, `;"P"`: P·A = L·U), `=QR(A)` (y `;"R"`), `=CHOLESKY(S)`, `=SVD(A)` (y `;"S"`, `;"V"`), `=VALORES.SINGULARES(A)` y `=GRAM.SCHMIDT(A)`.
- **Mínimos cuadrados**: `=MINIMOS.CUADRADOS(A; b)` es el x que hace mínimo ‖A·x − b‖.
- **Vectores**: `=PRODUCTO.ESCALAR(u; v)`, `=PRODUCTO.VECTORIAL(u; v)`, `=ANGULO.VECTORES(u; v)` y `=PROYECCION(b; v)`, que también proyecta sobre el espacio de las columnas de una matriz.
- **Dinámica**: `=ITERAR.MATRIZ(A; x₀; k)` da x₀, A·x₀ … Aᵏ·x₀, una fila por paso, y `=ESTADO.ESTACIONARIO(P)` el vector fijo de una matriz de Markov. `=SECUENCIA(n)` numera los pasos.

Y cuatro capas del lienzo, con los mismos deslizadores que las de cálculo (sus matrices y datos son rangos de la hoja):

- **Proyección y Gram–Schmidt**: u, v, la proyección de u sobre v, lo que queda perpendicular, el ángulo y el área del paralelogramo.
- **Mínimos cuadrados**: el polinomio del grado elegido que mejor ajusta unos puntos, con cada residuo y R².
- **SVD de una matriz 2×2**: A = U·Σ·Vᵀ como tres movimientos del círculo unidad (girar, estirar, girar); ▶ los anima.
- **Aᵏx**: con dos componentes, la órbita en el plano y las rectas de los autovectores; con más (Markov, Leslie), cada componente contra k, con su propia escala vertical.

El ejemplo **Álgebra lineal II** de la Guía tiene todo, en cinco hojas: Gauss, Descomposiciones, Mínimos cuadrados, Vectores y Dinámica.

Los números con formato General se redondean al ancho de la columna, como en Excel (0,4082482905 se ve 0,4082 en una columna angosta).

## Usarla con un link de claude.ai

`npm run build:artifact` genera `dist-artifact/cells.html`: la app entera en un solo archivo.
Se publica como página de claude.ai con dos permisos: `db` (los libros se guardan en la propia
página, compartidos entre quienes la abren, y los cambios de los demás llegan en uno o dos
segundos) y `downloads` (para bajar .xlsx y .csv). La primera vez, los libros que el navegador
tenía guardados se pasan solos a la página. Ver `src/storage/shared.ts`.

## Usarla desde cualquier navegador (link propio, gratis)

La app se publica sola en **GitHub Pages** con cada push a `main`
(`.github/workflows/pages.yml`): **https://marsellaaugusto-ai.github.io/CELLS/**

- La primera vez hay que activarlo una sola vez: en GitHub, *Settings → Pages → Build and deployment →
  Source: GitHub Actions*. Después, *Actions → Publicar en GitHub Pages → Run workflow* (o cualquier push a `main`).
- Se puede **instalar** como app (en Chrome o Edge: el ícono de instalar en la barra de direcciones; en el
  celular: *Agregar a la pantalla de inicio*) y **abre sin conexión** después de la primera vez.
- Los libros se guardan en ese navegador. Para compartirlos entre personas y dispositivos, configurá Supabase
  (ver *Guardar en la nube*) y cargá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como *variables* del
  repositorio (*Settings → Secrets and variables → Actions → Variables*).

También sirve Vercel, Netlify o Cloudflare Pages: comando de build `npm run build`, carpeta de salida `dist`.

## Conectar otras apps

Con la nube activada, cada libro tiene una dirección REST (la ves en **Conectar**):

```
GET  {SUPABASE_URL}/rest/v1/workbooks?id=eq.{ID}&select=data
```

Desde n8n, Make, Zapier o tu propio código se lee con la clave pública de Supabase y el token de un
usuario con acceso. Por ahora la API es de lectura: escribir celdas desde otras apps llega en una próxima versión.

## Estructura

> **Para programar en Cells** (personas o asistentes de IA): la arquitectura completa —flujo de datos, modelo del libro, cálculo, guardado, interfaz, pruebas, convenciones y recetas— está en **[docs/arquitectura.md](docs/arquitectura.md)**. Las reglas cortas que no hay que romper están en **[CLAUDE.md](CLAUDE.md)**.

| Carpeta | Contenido |
|---|---|
| `src/engine` | Motor de fórmulas, traducción del español, catálogo de funciones con sus argumentos (`functionCatalog.ts`), formato de números, cálculo iterativo (`iterate.ts`), teoría de números (`numberTheory.ts`), álgebra lineal (`linalg.ts`, `matrixFunctions.ts`, descomposiciones en `decompositions.ts`, Gauss paso a paso en `gaussSteps.ts`, vectores y Aᵏx en `vectors.ts`), números complejos (`complex.ts`, `complexFunctions.ts`), cónicas (`conics.ts`), sistemas por Rouché–Frobenius (`systems.ts`), matrices que se desbordan (`spill.ts`) y operaciones elemento a elemento (`arrayOps.ts`) |
| `src/examples` | Los ejemplos de la Guía, uno por archivo (ver su README) |
| `src/state` | Cambios al libro (insertar, formatear, ordenar, pegar…) |
| `src/io` | Abrir y guardar archivos de Excel |
| `src/collab` | Documento compartido, deshacer por persona, presencia y conexión en vivo |
| `src/storage` | Guardado en el navegador o en Supabase |
| `src/equations` | Lectura de fórmulas, nombres de variables, diagrama de ecuaciones y revisión de defectos |
| `src/canvas` | Lienzo de funciones: expresiones (`expr.ts`), el plano y el muestreo de curvas (`plane.ts`), capas listas para dibujar (`layers.ts`), raíces, extremos y cónicas (`analysis.ts`, `facts.ts`), transformaciones 2×2 (`transform.ts`), expresiones complejas (`complexExpr.ts`) transformaciones del plano: jacobiano, conformidad, inversa (`maps.ts`, `mapResults.ts`) las herramientas de cálculo: la matemática (`calculus.ts`), sus parámetros (`calcTools.ts`) y lo que dibujan y dicen (`calcLayers.ts`, `calcDraw.ts`), y las de álgebra lineal (`linalgTools.ts`, `linalgLayers.ts`) |
| `src/notation` | La fórmula escrita como matemática: niveles, índices de fórmulas copiadas, nombres propuestos (ver su README) |
| `public` | Ícono, manifiesto para instalar la app y el service worker que la deja abrir sin conexión |
| `src/components` | Interfaz: menú lateral (íconos en `ModeIcon.tsx`), paneles, cuadrícula y gráfico; `canvas/` dibuja el lienzo y lo ubica (flotante, carta, panel derecho, pestaña); `displays/` reparte el Esquema y el Programa (abajo, a la derecha, fijados, contraídos o en una ventana aparte, `PopoutWindow.tsx`); `programs/` es el editor de nodos, con el Gráfico del recorrido (`Trajectory.tsx`) y su panel para comparar valores iniciales (`TrajectoryPanel.tsx`) |
| `supabase/schema.sql` | Tabla y permisos de la base de datos |

## Licencia

© 2026 [TU NOMBRE]. Todos los derechos reservados. Ver `LICENSE` y las licencias de terceros en `THIRD_PARTY.md`.
