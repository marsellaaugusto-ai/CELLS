# Prototipo: fórmulas de Excel como ecuaciones con FormulaDAG

Genera el reporte «Fórmulas como diagrama»: convierte fórmulas de Excel a LaTeX y las dibuja
conectadas con [FormulaDAG](https://github.com/koaning/wigglystuff) (wigglystuff 0.6.3, MIT),
con valores que se recalculan al arrastrar los datos.

- `gen.py` — conversor fórmula → árbol → LaTeX (`\use{}` para fórmulas, `\tangle{}` o `\note{}`
  para datos) y cálculo del diagramado con FormulaDAG. Ejemplos de la planilla de torre.
- `build_report.py` — arma la página con FormulaDAG y KaTeX incluidos (sin cargas externas).
- `page.html` — la plantilla del reporte y el evaluador de fórmulas en el navegador.

Uso (con un clon de wigglystuff y KaTeX 0.18.7 descomprimido en `katex/package`):

```bash
python gen.py <ruta a wigglystuff> examples.json
python build_report.py <carpeta con ext/wigglystuff, katex/ y dag/>
```

FormulaDAG espera estar en un shadow root (como en un notebook): fuera de uno, su observador de
tema se vuelve a disparar a sí mismo y la página se cuelga.
