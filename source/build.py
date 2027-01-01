# python3 build.py OUT  makes, in OUT:
#   Retirement planner.html   one file for laptops
#   app/                      the phone and iPad app, to put at a web address
import re, sys, os, shutil, hashlib
d = os.path.dirname(os.path.abspath(__file__)) + '/'; out = sys.argv[1].rstrip('/') + '/'
def script(f):
    js = re.sub(r'\nif \(typeof module[^\n]*', '', open(d + f).read()).replace('</script', '<\\/script')
    return '<script>\n' + js + '\n</script>'
b = open(d + 'index.html').read()
for f in ['history.js', 'plan.js', 'engine.js', 'app.js']:
    tag = f'<script src="{f}"></script>'
    assert b.count(tag) == 1, f
    b = b.replace(tag, script(f))
open(out + 'Retirement planner.html', 'w').write(b)
def swap(s, old, new):
    assert s.count(old) == 1, old
    return s.replace(old, new)
b = swap(b, "img-src data:;", "img-src 'self' data:; manifest-src 'self'; worker-src 'self';")
b = swap(b, '<style>', '''<meta name="description" content="Will your money last? A projection from the figures you enter, not financial advice.">
<meta name="theme-color" content="#00a862" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0b7a4b" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Retirement">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">
<style>''')
b = swap(b, '</body>', script('app/install.js') + '\n</body>')
os.makedirs(out + 'app', exist_ok=True)
open(out + 'app/index.html', 'w').write(b)
names = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask.png']
for n in names: shutil.copyfile(d + 'app/' + n, out + 'app/' + n)
v = hashlib.sha256(b.encode() + b''.join(open(d + 'app/' + n, 'rb').read() for n in names)).hexdigest()[:10]
open(out + 'app/sw.js', 'w').write(swap(open(d + 'app/sw.js').read(), 'BUILD', v))
