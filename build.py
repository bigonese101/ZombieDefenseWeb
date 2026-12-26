# Joins the source files into one playable index.html
import base64, pathlib
root = pathlib.Path(__file__).parent
face = lambda fam, w, f: '@font-face{font-family:"%s";font-weight:%s;src:url(data:font/woff2;base64,%s) format("woff2")}' % (fam, w, base64.b64encode((root / 'fonts' / f).read_bytes()).decode())
fonts = '\n'.join([face('Saira Condensed', 800, 'saira-condensed-latin-800-normal.woff2')] + [face('Saira', w, f'saira-latin-{w}-normal.woff2') for w in (500, 700)])
html = (root / 'src/index.template.html').read_text(encoding='utf-8')
for tag, text in [('/*FONTS*/', fonts)] + [(f'/*{n.upper()}*/', (root / f'src/{n}.js').read_text(encoding='utf-8')) for n in ('sim', 'art', 'game')]:
    html = html.replace(tag, text)
(root / 'index.html').write_text(html, encoding='utf-8')
print(len(html), 'characters')
