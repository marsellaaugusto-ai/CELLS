// Lets people write formulas the way Spanish Excel / Google Sheets does:
// Spanish function names (SUMA, PROMEDIO, SI…) and ';' as argument separator.
// The engine itself only understands the English names and ','.

export const SPANISH_FUNCTIONS: Record<string, string> = {
  SUMA: 'SUM',
  PROMEDIO: 'AVERAGE',
  CONTAR: 'COUNT',
  'CONTAR.SI': 'COUNTIF',
  'SUMAR.SI': 'SUMIF',
  'PROMEDIO.SI': 'AVERAGEIF',
  SI: 'IF',
  'SI.ERROR': 'IFERROR',
  'SI.CONJUNTO': 'IFS',
  Y: 'AND',
  O: 'OR',
  NO: 'NOT',
  BUSCARV: 'VLOOKUP',
  BUSCARH: 'HLOOKUP',
  INDICE: 'INDEX',
  REDONDEAR: 'ROUND',
  'REDONDEAR.MAS': 'ROUNDUP',
  'REDONDEAR.MENOS': 'ROUNDDOWN',
  ENTERO: 'INT',
  RESIDUO: 'MOD',
  POTENCIA: 'POWER',
  RAIZ: 'SQRT',
  CONCATENAR: 'CONCATENATE',
  IZQUIERDA: 'LEFT',
  DERECHA: 'RIGHT',
  EXTRAE: 'MID',
  LARGO: 'LEN',
  MAYUSC: 'UPPER',
  MINUSC: 'LOWER',
  ESPACIOS: 'TRIM',
  TEXTO: 'TEXT',
  HOY: 'TODAY',
  AHORA: 'NOW',
  FECHA: 'DATE',
  'AÑO': 'YEAR',
  MES: 'MONTH',
  DIA: 'DAY',
  ALEATORIO: 'RAND',
  'ALEATORIO.ENTRE': 'RANDBETWEEN',
  ESBLANCO: 'ISBLANK',
  ESNUMERO: 'ISNUMBER',
  ESTEXTO: 'ISTEXT',
  PRODUCTO: 'PRODUCT',
  ABS: 'ABS',
  MAX: 'MAX',
  MIN: 'MIN',
  SUMAPRODUCTO: 'SUMPRODUCT',
  'SUMA.CUADRADOS': 'SUMSQ',
  CONTARA: 'COUNTA',
  COINCIDIR: 'MATCH',
  ELEGIR: 'CHOOSE',
  MEDIANA: 'MEDIAN',
  DESVEST: 'STDEV',
  // Math.
  SENO: 'SIN',
  ASENO: 'ASIN',
  SENOH: 'SINH',
  GRADOS: 'DEGREES',
  RADIANES: 'RADIANS',
  TRUNCAR: 'TRUNC',
  SIGNO: 'SIGN',
  'NUMERO.ROMANO': 'ROMAN',
  // Arithmetic and number theory (see numberTheory.ts).
  'ES.PAR': 'ISEVEN',
  'ES.IMPAR': 'ISODD',
  'ES.PRIMO': 'ISPRIME',
  'ES.DIVISIBLE': 'ISDIVISIBLE',
  'ES.PERFECTO': 'ISPERFECT',
  'SON.COPRIMOS': 'COPRIME',
  DIVISORES: 'DIVISORS',
  'NUM.DIVISORES': 'DIVCOUNT',
  'SUMA.DIVISORES': 'DIVSUM',
  FACTORIZAR: 'FACTORIZE',
  COTIZACION: 'QUOTE',
  ENLACE: 'BOOKLINK',
  'PRIMO.SIGUIENTE': 'NEXTPRIME',
  'PRIMO.N': 'NTHPRIME',
  'CONTAR.PRIMOS': 'PRIMECOUNT',
  'PHI.EULER': 'TOTIENT',
  'POTENCIA.MOD': 'MODPOW',
  'SUMA.DIGITOS': 'DIGITSUM',
  'M.C.D': 'GCD',
  'M.C.M': 'LCM',
  COCIENTE: 'QUOTIENT',
  SECUENCIA: 'SEQUENCE',
  CONVERTIR: 'CONVERT',
  COMBINAT: 'COMBIN',
  PERMUTACIONES: 'PERMUT',
  // Matrices.
  MINVERSA: 'MINVERSE',
  MMULT: 'MMULT',
  MDETERM: 'MDETERM',
  TRANSPONER: 'TRANSPOSE',
  // Matrix properties (matrixFunctions.ts). Accented spellings work too.
  'RANGO.MATRIZ': 'MRANK',
  NULIDAD: 'MNULLITY',
  TRAZA: 'MTRACE',
  'NORMA.MATRIZ': 'MNORM',
  MPOTENCIA: 'MPOWER',
  'MATRIZ.UNIDAD': 'MUNIT',
  MUNITARIA: 'MUNIT',
  ESCALONADA: 'RREF',
  NUCLEO: 'NULLSPACE',
  'NÚCLEO': 'NULLSPACE',
  AUTOVALORES: 'EIGENVALUES',
  AUTOVECTORES: 'EIGENVECTORS',
  'POLI.CARACTERISTICO': 'CHARPOLY',
  'POLI.CARACTERÍSTICO': 'CHARPOLY',
  'POLI.MINIMAL': 'MINPOLY',
  'POLI.MÍNIMO': 'MINPOLY',
  'FORMA.JORDAN': 'JORDAN',
  SIGNATURA: 'SIGNATURE',
  'ES.SIMETRICA': 'ISSYMMETRIC',
  'ES.SIMÉTRICA': 'ISSYMMETRIC',
  'ES.INVERTIBLE': 'ISINVERTIBLE',
  'ES.ORTOGONAL': 'ISORTHOGONAL',
  'ES.DIAGONALIZABLE': 'ISDIAGONALIZABLE',
  'ES.DEF.POSITIVA': 'ISPOSDEF',
  // Conics by their matrix, and linear systems (Rouché–Frobenius).
  'TIPO.CONICA': 'CONICTYPE',
  'TIPO.CÓNICA': 'CONICTYPE',
  'CENTRO.CONICA': 'CONICCENTER',
  'CENTRO.CÓNICA': 'CONICCENTER',
  'CONICA.REDUCIDA': 'CONICREDUCED',
  'CÓNICA.REDUCIDA': 'CONICREDUCED',
  'CLASIFICAR.SISTEMA': 'SYSTEMTYPE',
  'RESOLVER.SISTEMA': 'SOLVE',
  // Gauss step by step, decompositions, vectors and Aᵏx (matrixFunctions.ts).
  'GAUSS.PASOS': 'GAUSSSTEPS',
  'GAUSS.PASO': 'GAUSSSTEP',
  'GAUSS.OPERACION': 'GAUSSOP',
  'GAUSS.OPERACIÓN': 'GAUSSOP',
  LU: 'LUDECOMP',
  QR: 'QRDECOMP',
  'VALORES.SINGULARES': 'SINGULARVALUES',
  'GRAM.SCHMIDT': 'GRAMSCHMIDT',
  'MINIMOS.CUADRADOS': 'LEASTSQUARES',
  'MÍNIMOS.CUADRADOS': 'LEASTSQUARES',
  'PRODUCTO.ESCALAR': 'DOT',
  'PRODUCTO.VECTORIAL': 'CROSS',
  'ANGULO.VECTORES': 'VECANGLE',
  'ÁNGULO.VECTORES': 'VECANGLE',
  PROYECCION: 'PROJECT',
  'PROYECCIÓN': 'PROJECT',
  'ITERAR.MATRIZ': 'ITERATE',
  'ESTADO.ESTACIONARIO': 'STEADYSTATE',
  // Complex numbers (complexFunctions.ts): Excel's Spanish names, plus CCR and the polar ones.
  COMPLEJO: 'COMPLEX',
  'IM.REAL': 'IMREAL',
  IMAGINARIO: 'IMAGINARY',
  'IM.ABS': 'IMABS',
  'IM.GAMMA': 'IMGAMMA',
  'L.DIRICHLET': 'LDIRICHLET',
  'Z.HARDY': 'ZHARDY',
  'H.RADIAL': 'HRADIAL',
  // Calculus (calcFunctions.ts).
  DERIVAR: 'NDERIV',
  DERIVADA: 'DERIVATIVE',
  INTEGRAR: 'INTEGRATE',
  EVALUAR: 'EVALEXPR',
  // Calculus on data (gridFunctions.ts).
  'DERIVADA.DATOS': 'DATADERIV',
  'DERIVADA.PARCIAL': 'PARTIALDERIV',
  LAPLACIANO: 'LAPLACIAN',
  GRADIENTE: 'GRIDGRADIENT',
  'INTEGRAR.DATOS': 'DATAINTEGRAL',
  SUAVIZAR: 'SGSMOOTH',
  'ESTABILIDAD.CALOR': 'HEATSTABILITY',
  // Statistics (statFunctions.ts).
  'ALEATORIO.SEMILLA': 'SEEDEDRAND',
  'HIPERCUBO.LATINO': 'LATINHYPERCUBE',
  'SHAPIRO.WILK': 'SHAPIROWILK',
  'ANOVA.UN.FACTOR': 'ANOVAONEWAY',
  'PRUEBA.CHI.INDEPENDENCIA': 'CHIINDEP',
  SPEARMAN: 'SPEARMAN',
  'BOOTSTRAP.IC': 'BOOTSTRAPCI',
  'AJUSTAR.DISTRIBUCION': 'FITDIST',
  'AJUSTAR.DISTRIBUCIÓN': 'FITDIST',
  // Exact calculation with fractions (exactFunctions.ts).
  EXACTO: 'EXACTCALC',
  DESLIZADOR: 'SLIDER',
  'SUMA.EXACTA': 'EXACTSUM',
  'PRODUCTO.EXACTO': 'EXACTPRODUCT',
  'DECIMAL.EXACTO': 'EXACTDECIMAL',
  'FRACCION.MIXTA': 'MIXEDFRACTION',
  'FRACCIÓN.MIXTA': 'MIXEDFRACTION',
  PERIODO: 'DECIMALPERIOD',
  PERÍODO: 'DECIMALPERIOD',
  'EXACTO.VALOR': 'EXACTVALUE',
  'POTENCIA.EXACTA': 'EXACTPOWER',
  'FACT.EXACTO': 'EXACTFACT',
  'COMBINAT.EXACTO': 'EXACTCOMBIN',
  'MINVERSA.EXACTA': 'EXACTMINVERSE',
  'MDETERM.EXACTO': 'EXACTMDETERM',
  'MMULT.EXACTO': 'EXACTMMULT',
  'RESOLVER.EXACTO': 'EXACTSOLVE',
  'H.PSI': 'HPSI',
  'H.ENERGIA': 'HENERGY',
  'H.ENERGÍA': 'HENERGY',
  'IM.ANGULO': 'IMARGUMENT',
  'IM.ÁNGULO': 'IMARGUMENT',
  'IM.CONJUGADA': 'IMCONJUGATE',
  'IM.SUM': 'IMSUM',
  'IM.SUMA': 'IMSUM',
  'IM.SUSTR': 'IMSUB',
  'IM.PRODUCT': 'IMPRODUCT',
  'IM.PRODUCTO': 'IMPRODUCT',
  'IM.DIV': 'IMDIV',
  'IM.POT': 'IMPOWER',
  'IM.RAIZ2': 'IMSQRT',
  'IM.RAÍZ2': 'IMSQRT',
  'IM.EXP': 'IMEXP',
  'IM.LN': 'IMLN',
  'IM.LOG10': 'IMLOG10',
  'IM.LOG2': 'IMLOG2',
  'IM.SENO': 'IMSIN',
  'IM.COS': 'IMCOS',
  'IM.TAN': 'IMTAN',
  'IM.SENOH': 'IMSINH',
  'IM.COSH': 'IMCOSH',
  CCR: 'CCR',
  ZETA: 'ZETA',
  'IM.RAICES': 'IMROOTS',
  'IM.RAÍCES': 'IMROOTS',
  'IM.POLAR': 'IMPOLAR',
  'COMPLEJO.POLAR': 'IMFROMPOLAR',
  // Every function the engine knows, by its Spanish name in Excel (and with accents, as typed).
  DIRECCION: 'ADDRESS',
  AGREGAR: 'AGGREGATE',
  'NUMERO.ARABE': 'ARABIC',
  DESVPROM: 'AVEDEV',
  PROMEDIOA: 'AVERAGEA',
  'PROMEDIO.SI.CONJUNTO': 'AVERAGEIFS',
  'DISTR.BETA.N': 'BETA.DIST',
  'INV.BETA.N': 'BETA.INV',
  'BIN.A.DEC': 'BIN2DEC',
  'BIN.A.HEX': 'BIN2HEX',
  'BIN.A.OCT': 'BIN2OCT',
  'DISTR.BINOM.N': 'BINOM.DIST',
  'DISTR.BINOM.SERIE': 'BINOM.DIST.RANGE',
  'INV.BINOM': 'BINOM.INV',
  'BIT.Y': 'BITAND',
  'BIT.O': 'BITOR',
  'BIT.XO': 'BITXOR',
  'BIT.DESPLIZQDA': 'BITLSHIFT',
  'BIT.DESPLDCHA': 'BITRSHIFT',
  'MULTIPLO.SUPERIOR': 'CEILING',
  'MULTIPLO.SUPERIOR.MAT': 'CEILING.MATH',
  'MULTIPLO.SUPERIOR.EXACTO': 'CEILING.PRECISE',
  CELDA: 'CELL',
  CARACTER: 'CHAR',
  'DISTR.CHICUAD': 'CHISQ.DIST',
  'DISTR.CHICUAD.CD': 'CHISQ.DIST.RT',
  'INV.CHICUAD': 'CHISQ.INV',
  'INV.CHICUAD.CD': 'CHISQ.INV.RT',
  'PRUEBA.CHICUAD': 'CHISQ.TEST',
  LIMPIAR: 'CLEAN',
  CODIGO: 'CODE',
  COLUMNA: 'COLUMN',
  COLUMNAS: 'COLUMNS',
  'INTERVALO.CONFIANZA.NORM': 'CONFIDENCE.NORM',
  'INTERVALO.CONFIANZA.T': 'CONFIDENCE.T',
  'COEF.DE.CORREL': 'CORREL',
  'COVARIANZA.P': 'COVARIANCE.P',
  'COVARIANZA.M': 'COVARIANCE.S',
  SIFECHA: 'DATEDIF',
  FECHANUMERO: 'DATEVALUE',
  DIAS: 'DAYS',
  DIAS360: 'DAYS360',
  'DEC.A.BIN': 'DEC2BIN',
  'DEC.A.HEX': 'DEC2HEX',
  'DEC.A.OCT': 'DEC2OCT',
  'CONV.DECIMAL': 'DECIMAL',
  DESVIA2: 'DEVSQ',
  MONEDA: 'DOLLAR',
  'FECHA.MES': 'EDATE',
  'FIN.MES': 'EOMONTH',
  'FUN.ERROR': 'ERF',
  'FUN.ERROR.COMPL': 'ERFC',
  'TIPO.DE.ERROR': 'ERROR.TYPE',
  'REDONDEA.PAR': 'EVEN',
  IGUAL: 'EXACT',
  'DISTR.EXP.N': 'EXPON.DIST',
  'DISTR.F.N': 'F.DIST',
  'DISTR.F.CD': 'F.DIST.RT',
  'INV.F': 'F.INV',
  'INV.F.CD': 'F.INV.RT',
  'PRUEBA.F.N': 'F.TEST',
  'FACT.DOBLE': 'FACTDOUBLE',
  ENCONTRAR: 'FIND',
  ENCONTRARB: 'FINDB',
  'PRUEBA.FISHER.INV': 'FISHERINV',
  DECIMAL: 'FIXED',
  'MULTIPLO.INFERIOR': 'FLOOR',
  'MULTIPLO.INFERIOR.MAT': 'FLOOR.MATH',
  'MULTIPLO.INFERIOR.EXACTO': 'FLOOR.PRECISE',
  PRONOSTICO: 'FORECAST',
  'PRONOSTICO.LINEAL': 'FORECAST.LINEAR',
  'PRONOSTICO.ETS': 'FORECAST.ETS',
  FRECUENCIA: 'FREQUENCY',
  'DISTR.GAMMA.N': 'GAMMA.DIST',
  'INV.GAMMA': 'GAMMA.INV',
  'GAMMA.LN': 'GAMMALN',
  'GAMMA.LN.EXACTO': 'GAMMALN.PRECISE',
  'MEDIA.GEOM': 'GEOMEAN',
  'MAYOR.O.IGUAL': 'GESTEP',
  CRECIMIENTO: 'GROWTH',
  'MEDIA.ARMO': 'HARMEAN',
  'HEX.A.BIN': 'HEX2BIN',
  'HEX.A.DEC': 'HEX2DEC',
  'HEX.A.OCT': 'HEX2OCT',
  HORA: 'HOUR',
  'DISTR.HIPERGEOM.N': 'HYPGEOM.DIST',
  'SI.ND': 'IFNA',
  'INTERSECCION.EJE': 'INTERCEPT',
  ESERR: 'ISERR',
  ESERROR: 'ISERROR',
  ESLOGICO: 'ISLOGICAL',
  ESNOD: 'ISNA',
  ESNOTEXTO: 'ISNONTEXT',
  'ISO.NUM.DE.SEMANA': 'ISOWEEKNUM',
  ESREF: 'ISREF',
  CURTOSIS: 'KURT',
  'K.ESIMO.MAYOR': 'LARGE',
  'ESTIMACION.LINEAL': 'LINEST',
  'ESTIMACION.LOGARITMICA': 'LOGEST',
  'DISTR.LOGNORM': 'LOGNORM.DIST',
  'INV.LOGNORM': 'LOGNORM.INV',
  'MAX.SI.CONJUNTO': 'MAXIFS',
  'MIN.SI.CONJUNTO': 'MINIFS',
  MINUTO: 'MINUTE',
  'MODA.VARIOS': 'MODE.MULT',
  'MODA.UNO': 'MODE.SNGL',
  'REDOND.MULT': 'MROUND',
  NOD: 'NA',
  'DIAS.LAB': 'NETWORKDAYS',
  'DIAS.LAB.INTL': 'NETWORKDAYS.INTL',
  'DISTR.NORM.N': 'NORM.DIST',
  'INV.NORM': 'NORM.INV',
  'DISTR.NORM.ESTAND.N': 'NORM.S.DIST',
  'INV.NORM.ESTAND': 'NORM.S.INV',
  'VALOR.NUMERO': 'NUMBERVALUE',
  'OCT.A.BIN': 'OCT2BIN',
  'OCT.A.DEC': 'OCT2DEC',
  'OCT.A.HEX': 'OCT2HEX',
  'REDONDEA.IMPAR': 'ODD',
  'PERCENTIL.EXC': 'PERCENTILE.EXC',
  'PERCENTIL.INC': 'PERCENTILE.INC',
  PERCENTIL: 'PERCENTILE',
  'RANGO.PERCENTIL.EXC': 'PERCENTRANK.EXC',
  'RANGO.PERCENTIL.INC': 'PERCENTRANK.INC',
  'PERMUTACIONES.A': 'PERMUTATIONA',
  FI: 'PHI',
  PROBABILIDAD: 'PROB',
  NOMPROPIO: 'PROPER',
  'CUARTIL.EXC': 'QUARTILE.EXC',
  'CUARTIL.INC': 'QUARTILE.INC',
  CUARTIL: 'QUARTILE',
  'JERARQUIA.MEDIA': 'RANK.AVG',
  'JERARQUIA.EQV': 'RANK.EQ',
  JERARQUIA: 'RANK',
  REEMPLAZAR: 'REPLACE',
  REPETIR: 'REPT',
  FILA: 'ROW',
  FILAS: 'ROWS',
  'COEFICIENTE.R2': 'RSQ',
  HALLAR: 'SEARCH',
  SEGUNDO: 'SECOND',
  'SUMA.SERIES': 'SERIESSUM',
  'COEFICIENTE.ASIMETRIA': 'SKEW',
  'COEFICIENTE.ASIMETRIA.P': 'SKEW.P',
  PENDIENTE: 'SLOPE',
  'K.ESIMO.MENOR': 'SMALL',
  RAIZ2PI: 'SQRTPI',
  NORMALIZACION: 'STANDARDIZE',
  'DESVEST.P': 'STDEV.P',
  'DESVEST.M': 'STDEV.S',
  DESVESTA: 'STDEVA',
  DESVESTPA: 'STDEVPA',
  'ERROR.TIPICO.XY': 'STEYX',
  SUSTITUIR: 'SUBSTITUTE',
  SUBTOTALES: 'SUBTOTAL',
  'SUMAR.SI.CONJUNTO': 'SUMIFS',
  'CONTAR.SI.CONJUNTO': 'COUNTIFS',
  SUMAX2MENOSY2: 'SUMX2MY2',
  SUMAX2MASY2: 'SUMX2PY2',
  SUMAXMENOSY2: 'SUMXMY2',
  CAMBIAR: 'SWITCH',
  'DISTR.T.N': 'T.DIST',
  'DISTR.T.2C': 'T.DIST.2T',
  'DISTR.T.CD': 'T.DIST.RT',
  'INV.T': 'T.INV',
  'INV.T.2C': 'T.INV.2T',
  'PRUEBA.T.N': 'T.TEST',
  UNIRCADENAS: 'TEXTJOIN',
  NSHORA: 'TIME',
  HORANUMERO: 'TIMEVALUE',
  TENDENCIA: 'TREND',
  'MEDIA.ACOTADA': 'TRIMMEAN',
  TIPO: 'TYPE',
  UNICAR: 'UNICHAR',
  DIASEM: 'WEEKDAY',
  'NUM.DE.SEMANA': 'WEEKNUM',
  'DISTR.WEIBULL': 'WEIBULL.DIST',
  'DIA.LAB': 'WORKDAY',
  'DIA.LAB.INTL': 'WORKDAY.INTL',
  XO: 'XOR',
  'FRAC.AÑO': 'YEARFRAC',
  'PRUEBA.Z.N': 'Z.TEST',
  PAGO: 'PMT',
  VF: 'FV',
  VA: 'PV',
  VNA: 'NPV',
  BUSCARX: 'XLOOKUP',
  MODA: 'MODE',
  'CONTAR.BLANCO': 'COUNTBLANK',
  VALOR: 'VALUE',
  'DIRECCIÓN': 'ADDRESS',
  'NÚMERO.ÁRABE': 'ARABIC',
  'MÚLTIPLO.SUPERIOR': 'CEILING',
  'MÚLTIPLO.SUPERIOR.MAT': 'CEILING.MATH',
  'MÚLTIPLO.SUPERIOR.EXACTO': 'CEILING.PRECISE',
  'CARÁCTER': 'CHAR',
  'CÓDIGO': 'CODE',
  'FECHANÚMERO': 'DATEVALUE',
  'DÍAS': 'DAYS',
  'DÍAS360': 'DAYS360',
  'MÚLTIPLO.INFERIOR': 'FLOOR',
  'MÚLTIPLO.INFERIOR.MAT': 'FLOOR.MATH',
  'MÚLTIPLO.INFERIOR.EXACTO': 'FLOOR.PRECISE',
  'PRONÓSTICO': 'FORECAST',
  'PRONÓSTICO.LINEAL': 'FORECAST.LINEAR',
  'PRONÓSTICO.ETS': 'FORECAST.ETS',
  'MEDÍA.GEOM': 'GEOMEAN',
  'MEDÍA.ARMO': 'HARMEAN',
  'INTERSECCIÓN.EJE': 'INTERCEPT',
  'ESLÓGICO': 'ISLOGICAL',
  'K.ÉSIMO.MAYOR': 'LARGE',
  'ESTIMACIÓN.LINEAL': 'LINEST',
  'ESTIMACIÓN.LOGARÍTMICA': 'LOGEST',
  'DÍAS.LAB': 'NETWORKDAYS',
  'DÍAS.LAB.INTL': 'NETWORKDAYS.INTL',
  'VALOR.NÚMERO': 'NUMBERVALUE',
  'JERARQUÍA.MEDIA': 'RANK.AVG',
  'JERARQUÍA.EQV': 'RANK.EQ',
  'JERARQUÍA': 'RANK',
  'COEFICIENTE.ASIMETRÍA': 'SKEW',
  'COEFICIENTE.ASIMETRÍA.P': 'SKEW.P',
  'K.ÉSIMO.MENOR': 'SMALL',
  'RAÍZ2PI': 'SQRTPI',
  'NORMALIZACIÓN': 'STANDARDIZE',
  'ERROR.TÍPICO.XY': 'STEYX',
  'HORANÚMERO': 'TIMEVALUE',
  'MEDÍA.ACOTADA': 'TRIMMEAN',
  'DÍASEM': 'WEEKDAY',
  'DÍA.LAB': 'WORKDAY',
  'DÍA.LAB.INTL': 'WORKDAY.INTL',
  // Added by Cells (financial, data, interpolation).
  TASA: 'RATE',
  TIR: 'IRR',
  'TIR.NO.PER': 'XIRR',
  'VNA.NO.PER': 'XNPV',
  NPER: 'NPER',
  PAGOINT: 'IPMT',
  PAGOPRIN: 'PPMT',
  'PAGO.INT.ENTRE': 'CUMIPMT',
  'PAGO.PRINC.ENTRE': 'CUMPRINC',
  'INT.EFECTIVO': 'EFFECT',
  'TASA.NOMINAL': 'NOMINAL',
  SLN: 'SLN',
  SYD: 'SYD',
  DB: 'DB',
  DDB: 'DDB',
  FILTRAR: 'FILTER',
  ORDENAR: 'SORT',
  UNICOS: 'UNIQUE',
  'ÚNICOS': 'UNIQUE',
  'PRUEBA.T': 'T.TEST',
  INTERPOLAR: 'INTERPOLATE',
  CONSTANTE: 'CONSTANT',
  'INTERPOLAR.DOBLE': 'INTERPOLATE2',
  AMORTIZACION: 'AMORTIZATION',
  'AMORTIZACIÓN': 'AMORTIZATION',
  TIRM: 'MIRR',
  'VF.PLAN': 'FVSCHEDULE',
  'P.DURACION': 'PDURATION',
  'P.DURACIÓN': 'PDURATION',
  RRI: 'RRI',
  DVS: 'VDB',
  'INT.PAGO.DIR': 'ISPMT',
  'MONEDA.DEC': 'DOLLARDE',
  'MONEDA.FRAC': 'DOLLARFR',
  PRECIO: 'PRICE',
  RENDTO: 'YIELD',
  DURACION: 'DURATION',
  'DURACIÓN': 'DURATION',
  'DURACION.MODIF': 'MDURATION',
  'DURACIÓN.MODIF': 'MDURATION',
  'INT.ACUM': 'ACCRINT',
  'INT.ACUM.V': 'ACCRINTM',
  'TASA.DESC': 'DISC',
  'TASA.INT': 'INTRATE',
  'PRECIO.DESCUENTO': 'PRICEDISC',
  'PRECIO.VENCIMIENTO': 'PRICEMAT',
  'CANTIDAD.RECIBIDA': 'RECEIVED',
  'RENDTO.DESC': 'YIELDDISC',
  'RENDTO.VENCTO': 'YIELDMAT',
  'LETRA.DE.TES.PRECIO': 'TBILLPRICE',
  'LETRA.DE.TES.RENDTO': 'TBILLYIELD',
  'LETRA.DE.TES.EQV.A.BONO': 'TBILLEQ',
  'CUPON.DIAS': 'COUPDAYS',
  'CUPON.DIAS.L1': 'COUPDAYBS',
  'CUPON.DIAS.L2': 'COUPDAYSNC',
  'CUPON.FECHA.L1': 'COUPPCD',
  'CUPON.FECHA.L2': 'COUPNCD',
  'CUPON.NUM': 'COUPNUM',
  // Cells' own, for evaluating projects.
  RECUPERO: 'PAYBACK',
  'RECUPERO.DESC': 'DPAYBACK',
  'INDICE.RENTABILIDAD': 'PROFITINDEX',
  'ÍNDICE.RENTABILIDAD': 'PROFITINDEX',
  'TASA.REAL': 'REALRATE',
  'TASA.EQUIV': 'EQRATE',
  'MONEDA.CONSTANTE': 'CONSTANTPRICES',
  'INFLACION.ACUMULADA': 'CUMINFLATION',
  'INFLACIÓN.ACUMULADA': 'CUMINFLATION',
  ELEGIRCOLS: 'CHOOSECOLS',
  APILARH: 'HSTACK',
  AGRUPARPOR: 'GROUPBY',
  PIVOTARPOR: 'PIVOTBY',
  PORCENTAJEDE: 'PERCENTOF',
  'VAR.S': 'VAR.S',
  'VAR.P': 'VAR.P',
};

/** Functions that take another function by name (=AGRUPARPOR(A2:A9; B2:B9; SUMA)). */
const TAKES_FUNCTION = new Set(['GROUPBY', 'PIVOTBY']);
/** The functions they can take, by English name. */
const PASSABLE = new Set(['SUM', 'AVERAGE', 'COUNT', 'COUNTA', 'MAX', 'MIN', 'MEDIAN', 'PRODUCT', 'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P', 'PERCENTOF', 'ARRAYTOTEXT']);
/** Prefixes Excel writes in files before newer functions; Cells reads them without. */
const FILE_PREFIX = /^(?:_xlfn\.|_xlws\.|_xleta\.)+/i;
const EXCEL_PREFIX: Record<string, string> = { GROUPBY: '_xlfn.', PIVOTBY: '_xlfn.', PERCENTOF: '_xlfn.', CHOOSECOLS: '_xlfn.', HSTACK: '_xlfn.' };

/** VERDADERO and FALSO as values (=SI(A1;VERDADERO;FALSO)), not only as functions. */
const SPANISH_CONSTANTS: Record<string, string> = { VERDADERO: 'TRUE', FALSO: 'FALSE' };

const IDENT_START = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ_]/;
const IDENT_PART = /[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ_.]/;

/**
 * Whether a formula is written the Spanish way, where a comma between digits is a decimal comma
 * (=1,5+1, =REDONDEAR(2,345;2)): it separates arguments with ';', uses a Spanish function name,
 * or calls no function at all (so a comma can't be separating arguments). English formulas, as
 * Excel files bring them (=ROUND(A1,2)), keep their commas.
 */
function spanishStyle(src: string): boolean {
  let calls = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      i++;
      while (i < src.length && !(src[i] === ch && src[i + 1] !== ch)) i += src[i] === ch ? 2 : 1;
      continue;
    }
    if (ch === ';') return true;
    if (IDENT_START.test(ch) && !IDENT_PART.test(src[i - 1] ?? '')) {
      let j = i + 1;
      while (j < src.length && IDENT_PART.test(src[j])) j++;
      let k = j;
      while (src[k] === ' ') k++;
      if (src[k] === '(') {
        calls = true;
        const word = src.slice(i, j).toUpperCase();
        if (SPANISH_FUNCTIONS[word] && SPANISH_FUNCTIONS[word] !== word) return true;
      }
      i = j - 1;
    }
  }
  return !calls;
}

export function translateFormula(src: string, { excel = false }: { excel?: boolean } = {}): string {
  const decimalComma = spanishStyle(src);
  let out = '';
  let i = 0;
  let braces = 0;
  // The function each open parenthesis belongs to ('' for plain grouping).
  const calls: string[] = [];
  let lastFn: string | null = null;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      // Copy string literals / quoted sheet names verbatim ("" and '' are escapes).
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === ch) {
          if (src[j + 1] === ch) j += 2;
          else break;
        } else j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === '{') braces++;
    if (ch === '}') braces--;
    if (ch === ';' && braces === 0) {
      out += ',';
      i++;
      continue;
    }
    // A number: its decimal comma (2,5) becomes a point for the engine.
    if (/\d/.test(ch) && !IDENT_PART.test(src[i - 1] ?? '')) {
      let j = i;
      while (/\d/.test(src[j] ?? '')) j++;
      if (decimalComma && braces === 0 && src[j] === ',' && /\d/.test(src[j + 1] ?? '')) {
        out += `${src.slice(i, j)}.`;
        i = j + 1;
        continue;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (IDENT_START.test(ch)) {
      let j = i + 1;
      while (j < src.length && IDENT_PART.test(src[j])) j++;
      const written = src.slice(i, j);
      const word = written.replace(FILE_PREFIX, '');
      let k = j;
      while (src[k] === ' ') k++;
      const upper = word.toUpperCase();
      if (src[k] === '(') {
        const fn = SPANISH_FUNCTIONS[upper] ?? (word !== written ? upper : null);
        lastFn = (fn ?? upper).toUpperCase();
        out += excel && EXCEL_PREFIX[lastFn] ? EXCEL_PREFIX[lastFn] + lastFn : fn ?? written;
      } else {
        const passed = SPANISH_FUNCTIONS[upper] ?? upper;
        if (TAKES_FUNCTION.has(calls[calls.length - 1] ?? '') && PASSABLE.has(passed)) out += excel ? `_xleta.${passed}` : `"${passed}"`;
        else out += SPANISH_CONSTANTS[upper] ?? written;
        lastFn = null;
      }
      i = j;
      continue;
    }
    if (ch === '(') {
      calls.push(lastFn ?? '');
      lastFn = null;
    } else if (ch === ')') calls.pop();
    else if (ch !== ' ') lastFn = null;
    out += ch;
    i++;
  }
  return out;
}
