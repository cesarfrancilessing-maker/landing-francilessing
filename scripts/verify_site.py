#!/usr/bin/env python3
"""Verificación del sitio (C2 + C3 del brief).

- Todos los <img>/<link>/<script> de los HTML resuelven a archivos locales.
- Peso total de site/ <= 500 KB (presupuesto de la landing; se excluye
  site/panel/app/, que es el bundle compilado de Cockpit GTD servido bajo
  el panel interno protegido y no forma parte de la landing pública).
- Tags HTML balanceados (parser con pila, elementos void excluidos).

Uso: python3 scripts/verify_site.py   (exit 0 = OK)
"""
import os
import sys
from html.parser import HTMLParser

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), ".."))
SITE = os.path.join(ROOT, "site")
MAX_BYTES = 500 * 1024
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input",
        "link", "meta", "param", "source", "track", "wbr"}


class Checker(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.stack = []
        self.errors = []
        self.refs = []

    def handle_starttag(self, tag, attrs):
        if tag not in VOID:
            self.stack.append(tag)
        a = dict(attrs)
        if tag == "img" and a.get("src"):
            self.refs.append(("img", a["src"]))
        if tag == "script" and a.get("src"):
            self.refs.append(("script", a["src"]))
        if tag == "link" and a.get("href"):
            self.refs.append(("link", a["href"]))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID and self.stack and self.stack[-1] == tag:
            self.stack.pop()

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if not self.stack:
            self.errors.append(f"cierre sin apertura: </{tag}>")
            return
        if self.stack[-1] != tag:
            self.errors.append(f"esperaba </{self.stack[-1]}>, llegó </{tag}>")
            if tag in self.stack:
                while self.stack and self.stack[-1] != tag:
                    self.stack.pop()
                self.stack.pop()
        else:
            self.stack.pop()


def is_local(ref):
    return not (ref.startswith(("http://", "https://", "mailto:", "data:", "#", "//")))


def main():
    ok = True
    htmls = [f for f in os.listdir(SITE) if f.endswith(".html")]
    for name in sorted(htmls):
        path = os.path.join(SITE, name)
        with open(path, encoding="utf-8") as f:
            c = Checker(path)
            c.feed(f.read())
            c.close()
        if c.stack:
            ok = False
            print(f"FAIL {name}: tags sin cerrar: {c.stack}")
        for err in c.errors:
            ok = False
            print(f"FAIL {name}: {err}")
        for kind, ref in c.refs:
            if not is_local(ref):
                continue
            target = os.path.normpath(os.path.join(SITE, ref.split("#")[0].split("?")[0]))
            if not os.path.isfile(target):
                ok = False
                print(f"FAIL {name}: <{kind}> apunta a inexistente: {ref}")
        print(f"OK   {name}: {len(c.refs)} referencias, tags balanceados")

    total = 0
    excluido = 0
    panel_app = os.path.join(SITE, "panel", "app")
    for dirpath, dirs, files in os.walk(SITE):
        # node_modules y .vercel son infraestructura local, no se despliegan
        dirs[:] = [d for d in dirs if d not in ("node_modules", ".vercel")]
        for f in files:
            size = os.path.getsize(os.path.join(dirpath, f))
            if dirpath == panel_app or dirpath.startswith(panel_app + os.sep):
                excluido += size
                continue
            total += size
    print(f"site/ total (sin panel/app): {total} bytes ({total / 1024:.1f} KB), límite {MAX_BYTES} bytes")
    print(f"site/panel/app/ (bundle Cockpit GTD, fuera del presupuesto): {excluido} bytes ({excluido / 1024:.1f} KB)")
    if total > MAX_BYTES:
        ok = False
        print("FAIL: site/ supera 500 KB")

    print("RESULTADO:", "OK" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()