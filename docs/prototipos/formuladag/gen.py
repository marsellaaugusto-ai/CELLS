"""Prototype: turn spreadsheet formulas into FormulaDAG states (LaTeX + edges + live values).

Excel formula -> tokens (openpyxl) -> AST -> LaTeX for FormulaDAG, plus the AST as JSON so the
page can recalculate in the browser when a number is dragged.
"""
import json, math, re, sys, types

sys.path.insert(0, sys.argv[1])  # wigglystuff checkout
pkg = types.ModuleType("wigglystuff"); pkg.__path__ = [sys.argv[1] + "/wigglystuff"]; sys.modules["wigglystuff"] = pkg
from wigglystuff.formula_dag import FormulaDAG, _STATE_TRAITS
from openpyxl.formula.tokenizer import Tokenizer, Token

# ---------- parser ----------
PREC = {"=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5}

def parse(formula):
    toks = [t for t in Tokenizer("=" + formula).items if t.type != Token.WSPACE]
    pos = 0
    def peek(): return toks[pos] if pos < len(toks) else None
    def take():
        nonlocal pos; pos += 1; return toks[pos - 1]
    def primary():
        t = take()
        if t.type == Token.OP_PRE:
            return {"t": "neg", "a": expr(6)} if t.value == "-" else expr(6)
        if t.type == Token.OPERAND:
            if t.subtype == Token.NUMBER: return {"t": "num", "v": float(t.value)}
            if t.subtype == Token.TEXT: return {"t": "str", "v": t.value.strip('"')}
            if t.subtype == Token.LOGICAL: return {"t": "num", "v": 1.0 if t.value.upper() == "TRUE" else 0.0}
            v = t.value.replace("$", "")
            return {"t": "range", "a": v.split(":")[0], "b": v.split(":")[1]} if ":" in v else {"t": "ref", "k": v}
        if t.type == Token.FUNC and t.subtype == Token.OPEN:
            name, args = t.value[:-1].upper(), []
            if not (peek().type == Token.FUNC and peek().subtype == Token.CLOSE):
                while True:
                    args.append(expr(0))
                    if peek().type == Token.SEP: take(); continue
                    break
            take()
            return {"t": "fn", "f": name, "args": args}
        if t.type == Token.PAREN and t.subtype == Token.OPEN:
            e = expr(0); take(); return {"t": "par", "a": e}
        raise ValueError(f"no entiendo {t.value!r}")
    def expr(minp):
        left = primary()
        while peek() is not None and peek().type == Token.OP_IN and PREC[peek().value] >= minp:
            op = take().value
            right = expr(PREC[op] + (0 if op == "^" else 1))
            left = {"t": "op", "o": op, "a": left, "b": right}
        return left
    return expr(0)

# ---------- LaTeX ----------
def col(k): return re.match(r"[A-Z]+", k).group(0)
def row(k): return int(re.search(r"\d+", k).group(0))
def cells_in(a, b):
    def n(c): return sum((ord(ch) - 64) * 26 ** i for i, ch in enumerate(reversed(c)))
    def l(i):
        s = ""
        while i: i, r = divmod(i - 1, 26); s = chr(65 + r) + s
        return s
    return [l(c) + str(r) for r in range(row(a), row(b) + 1) for c in range(n(col(a)), n(col(b)) + 1)]

def latex(node, sheet, mode, here):
    def ref(k):
        if k in sheet["formulas"]: return rf"\use{{{k}}}"
        if k in sheet["inputs"]:
            # numbers: a draggable value; symbols: the input's symbol, with its description on hover
            return rf"\tangle{{{k}}}" if mode == "num" else rf"\note{{n{k}x{here}}}{{{sheet['inputs'][k]['symbol']}}}"
        return rf"\mathrm{{{k}}}"
    def wrap(n):  # a base or factor that needs brackets around it
        s = go(n)
        return rf"\left({s}\right)" if n["t"] in ("op", "neg") else s
    def go(n):
        t = n["t"]
        if t == "num": return f"{n['v']:g}".replace(".", "{,}")
        if t == "str": return rf"\text{{{n['v']}}}"
        if t == "ref": return ref(n["k"])
        if t == "range":
            ks = cells_in(n["a"], n["b"])
            return " + ".join(ref(k) for k in ks) if len(ks) <= 4 else rf"\mathrm{{{n['a']}}}\ldots\mathrm{{{n['b']}}}"
        if t == "par": return rf"\left({go(n['a'])}\right)"
        if t == "neg": return "-" + wrap(n["a"])
        if t == "op":
            o, a, b = n["o"], n["a"], n["b"]
            if o == "/": return rf"\frac{{{go(a['a']) if a['t']=='par' else go(a)}}}{{{go(b['a']) if b['t']=='par' else go(b)}}}"
            if o == "^": return rf"{{{wrap(a)}}}^{{{go(b)}}}"
            if o == "*": return rf"{wrap(a) if a['t']=='op' and a['o'] in '+-' else go(a)} \cdot {wrap(b) if b['t']=='op' and b['o'] in '+-' else go(b)}"
            sym = {"=": "=", "<>": r"\neq", "<=": r"\leq", ">=": r"\geq", "&": r"\mathbin{\&}"}.get(o, o)
            return f"{go(a)} {sym} {go(b)}"
        if t == "fn":
            f, args = n["f"], n["args"]
            if f == "POWER": return rf"{{{wrap(args[0]) if args[0]['t'] != 'par' else go(args[0])}}}^{{{go(args[1])}}}"
            if f == "SQRT": return rf"\sqrt{{{go(args[0])}}}"
            if f == "PI": return r"\pi"
            if f == "ABS": return rf"\left|{go(args[0])}\right|"
            if f == "SUM":
                if len(args) == 1 and args[0]["t"] == "range" and len(cells_in(args[0]["a"], args[0]["b"])) > 4:
                    return rf"\sum \left({go(args[0])}\right)"
                return " + ".join(go(a) for a in args)
            if f in ("MAX", "MIN"): return rf"\{f.lower()}\left({', '.join(go(a) for a in args)}\right)"
            if f == "IF":
                return rf"\begin{{cases}} {go(args[1])} & \text{{si }} {go(args[0])} \\ {go(args[2])} & \text{{si no}} \end{{cases}}"
            return rf"\operatorname{{{f}}}\left({', '.join(go(a) for a in args)}\right)"
        raise ValueError(t)
    return go(node)

# ---------- one example ----------
def build(sheet, mode):
    formulas, js = {}, {}
    for k, f in sheet["formulas"].items():
        ast = parse(f["excel"])
        js[k] = ast
        formulas[k] = {"tex": f"{f['symbol']} = {latex(ast, sheet, mode, k)}", "label": f"{f['label']} · {k}", "digits": f.get("digits", 3),
                       # placeholder fn so the widget lays out values; the page recalculates in the browser
                       }
    params = {k: {"value": v["value"], "min_value": v["min"], "max_value": v["max"], "step": v["step"], "digits": v.get("digits", 2)}
              for k, v in sheet["inputs"].items()}
    used = {m for f in formulas.values() for m in re.findall(r"\\tangle\{(\w+)\}", f["tex"])}
    params = {k: v for k, v in params.items() if k in used}
    notes = None
    if mode == "sym":
        notes = {}
        for f in formulas.values():
            for name, k in re.findall(r"\\note\{(n(\w+?)x\w+)\}", f["tex"]):
                v = sheet["inputs"][k]
                notes[name] = f"{v['label']} = {v['value']:g}".replace(".", ",")
    w = FormulaDAG(formulas, params or None, notes, legend=True)
    state = {name: getattr(w, name) for name in _STATE_TRAITS}
    state["formulas"] = [{k: v for k, v in f.items() if k != "fn"} for f in state["formulas"]]
    # the symbol shown for each number: its own symbol, not the cell name
    for k, v in sheet["inputs"].items():
        if k in state["parameters"]: state["parameters"][k]["label"] = v["label"]
    excel = {k: f["excel"] for k, f in sheet["formulas"].items()}
    return {"state": state, "ast": js, "excel": excel, "inputs": {k: {"symbol": v["symbol"], "label": v["label"], "value": v["value"]} for k, v in sheet["inputs"].items()}}

SHEETS = {
    "viento": {
        "inputs": {
            "B5": {"value": 30, "min": 0, "max": 200, "step": 1, "digits": 0, "symbol": "z", "label": "Altura z (m)"},
            "F5": {"value": 366, "min": 200, "max": 500, "step": 1, "digits": 0, "symbol": "z_g", "label": "Altura gradiente z_g (m)"},
            "G5": {"value": 7, "min": 5, "max": 12, "step": 0.1, "digits": 1, "symbol": r"\alpha", "label": "Exponente α"},
            "C5": {"value": 51, "min": 30, "max": 70, "step": 1, "digits": 0, "symbol": "V", "label": "Velocidad básica V (m/s)"},
            "D5": {"value": 0.85, "min": 0.5, "max": 1, "step": 0.01, "digits": 2, "symbol": "K_d", "label": "Factor de direccionalidad K_d"},
            "E5": {"value": 1, "min": 0.8, "max": 1.2, "step": 0.01, "digits": 2, "symbol": "I", "label": "Factor de importancia I"},
            "I5": {"value": 1, "min": 1, "max": 2, "step": 0.01, "digits": 2, "symbol": "K_{zt}", "label": "Factor topográfico K_zt"},
        },
        "formulas": {
            "H5": {"excel": "2.01*POWER(B5/F5,2/G5)", "symbol": "K_z", "label": "Coeficiente de exposición", "digits": 3},
            "M5": {"excel": "0.613*I5*D5*POWER(C5,2)*E5*H5", "symbol": "q_z", "label": "Presión dinámica (N/m²)", "digits": 0},
        },
    },
    "inercia": {
        "inputs": {
            "B4": {"value": 0.2, "min": 0.05, "max": 1, "step": 0.01, "digits": 2, "symbol": "b", "label": "Ancho del alma b (m)"},
            "C4": {"value": 3, "min": 0.5, "max": 8, "step": 0.05, "digits": 2, "symbol": "h", "label": "Altura del alma h (m)"},
            "E4": {"value": 1, "min": 0.1, "max": 3, "step": 0.05, "digits": 2, "symbol": "b_m", "label": "Ancho del ala superior b_m (m)"},
            "F4": {"value": 0.2, "min": 0.05, "max": 1, "step": 0.01, "digits": 2, "symbol": "d", "label": "Alto del ala superior d (m)"},
        },
        "formulas": {
            "D4": {"excel": "B4*POWER(C4,3)/12", "symbol": "J_{alma}", "label": "Momento de inercia del alma (m⁴)", "digits": 4},
            "G4": {"excel": "(C4+F4)/2", "symbol": "x", "label": "Distancia entre ejes de inercia (m)", "digits": 3},
            "H4": {"excel": "E4*POWER(F4,3)/12+E4*F4*POWER(G4,2)", "symbol": "J_{ala}", "label": "Momento de inercia del ala superior (m⁴)", "digits": 4},
            "N4": {"excel": "D4+H4", "symbol": "J", "label": "Momento de inercia del perfil (m⁴)", "digits": 4},
        },
    },
    "errores": {
        "inputs": {
            "B5": {"value": 0, "min": 0, "max": 10, "step": 0.5, "digits": 1, "symbol": "k_1", "label": "Rigidez tabique 1"},
            "B6": {"value": 0, "min": 0, "max": 10, "step": 0.5, "digits": 1, "symbol": "k_2", "label": "Rigidez tabique 2"},
            "B7": {"value": 0, "min": 0, "max": 10, "step": 0.5, "digits": 1, "symbol": "k_3", "label": "Rigidez tabique 3"},
            "D5": {"value": 120, "min": 0, "max": 500, "step": 5, "digits": 0, "symbol": "F", "label": "Fuerza total F (kN)"},
        },
        "formulas": {
            "B25": {"excel": "SUM(B5:B7)", "symbol": r"\Sigma k", "label": "Rigidez total", "digits": 2},
            "C5": {"excel": "B5/B25", "symbol": "c_1", "label": "Fracción del tabique 1", "digits": 3},
            "E5": {"excel": "C5*D5", "symbol": "F_1", "label": "Fuerza en el tabique 1 (kN)", "digits": 1},
        },
    },
}

out = {name: {"num": build(s, "num"), "sym": build(s, "sym")} for name, s in SHEETS.items()}
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False)
for name, ex in out.items():
    print(name, [f["lhs"] + " = " + f["tex"] for f in ex["sym"]["state"]["formulas"]])
