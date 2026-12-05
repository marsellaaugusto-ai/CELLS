"""Assembles the FormulaDAG report page: FormulaDAG (MIT) + KaTeX (MIT) inlined, examples as data."""
import base64, json, re, sys
from pathlib import Path

S = Path(sys.argv[1])
dag_js = (S / "ext/wigglystuff/wigglystuff/static/formula-dag.js").read_text()
dag_css = (S / "ext/wigglystuff/wigglystuff/static/formula-dag.css").read_text()
kdir = S / "katex/package/dist"
katex_mjs = (kdir / "katex.mjs").read_text()
katex_css = (kdir / "katex.min.css").read_text()

# KaTeX fonts as data URIs (woff2 only), so the page loads nothing but Google Fonts.
def font_uri(m):
    data = base64.b64encode((kdir / "fonts" / m.group(1)).read_bytes()).decode()
    return f'url(data:font/woff2;base64,{data}) format("woff2")'
katex_css = re.sub(r'url\(fonts/([^)]+\.woff2)\) format\("woff2"\)', font_uri, katex_css)
katex_css = re.sub(r',url\(fonts/[^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)', "", katex_css)
assert "url(fonts/" not in katex_css, "a KaTeX font was left as a file reference"

# FormulaDAG: use the inlined KaTeX and stylesheet instead of fetching them.
dag_js = dag_js.replace("katexPromise = import(KATEX_MODULE_URL);", "katexPromise = Promise.resolve({ default: window.__katex });")
dag_js = dag_js.replace(
    'function katexCssLink() {\n  const link = document.createElement("link");\n  link.rel = "stylesheet";\n  link.href = KATEX_CSS_URL;\n  link.dataset.formulaDagKatex = "true";\n  return link;\n}',
    'function katexCssLink() {\n  const style = document.createElement("style");\n  style.textContent = window.__katexCss;\n  style.dataset.formulaDagKatex = "true";\n  return style;\n}',
)
dag_js = dag_js.replace("""document.querySelector('link[data-formula-dag-katex="true"]')""", """document.querySelector('[data-formula-dag-katex="true"]')""")
dag_js = dag_js.replace("export default { render };", "window.__formulaDagRender = render;")
assert "import(KATEX_MODULE_URL)" not in dag_js and "window.__katexCss" in dag_js and "__formulaDagRender" in dag_js

katex_mjs = re.sub(r"export \{[^}]*katex as default[^}]*\};\s*$", "window.__katex = katex;\n", katex_mjs)
assert "window.__katex = katex" in katex_mjs

examples = json.loads((S / "dag/examples.json").read_text())
for ex in examples.values():
    for mode in ex.values():
        for f in mode["state"]["formulas"]:
            f["has_fn"] = True

esc = lambda s: s.replace("</script", "<\\/script").replace("�", "\\ufffd")
page = (S / "dag/page.html").read_text()
page = page.replace("/*DAG_CSS_JS*/", json.dumps(dag_css).replace("</", "<\\/"))
page = page.replace("/*EXAMPLES*/", json.dumps(examples, ensure_ascii=False).replace("<", "\\u003c"))
page = page.replace("/*KATEX_CSS*/", json.dumps(katex_css))
page = page.replace("/*KATEX_JS*/", esc(katex_mjs))
page = page.replace("/*DAG_JS*/", esc(dag_js))
(S / "dag/formulas-como-diagrama.html").write_text(page)
print(f"{len(page) / 1e6:.2f} MB")
