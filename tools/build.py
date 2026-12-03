"""Assemble the deployable static site into dist/ from the unit folders.

Stdlib only. dist/ is generated: delete and rebuild freely, never edit by hand.
Layout in dist/ mirrors the runtime URLs:
  index.html, style.css, icon.svg      <- units/place-explorer/
  units/<unit>/src/*.js                <- units/<unit>/src/   (relative ES-module imports keep working)
  data/                                <- units/map-data/data/
  vendor/                              <- third_party/maplibre/
  vercel.json                          <- vercel.json (headers and cleanUrls only)
"""
import hashlib,json,os,pathlib,shutil
R=pathlib.Path(__file__).resolve().parents[1];U=R/'units';D=R/'dist'
# Keep the Vercel project link (dist/.vercel) across rebuilds so redeploys hit the same project/URL.
L=R/'.vercel-link';V=D/'.vercel'
if V.is_dir():shutil.rmtree(L,ignore_errors=True);shutil.copytree(V,L)
if D.exists():shutil.rmtree(D)
D.mkdir()
if L.is_dir():shutil.copytree(L,V);(D/'.gitignore').write_text('.vercel\n')
# SITE_URL = public address used in canonical/OG tags, robots.txt, sitemap.xml. Set it to the official domain when deploying.
SITE=os.environ.get('SITE_URL','https://gta6-hub-gamma.vercel.app').rstrip('/')
# MAP_VERSION = hash of the map geometry files. The page adds it to their URLs (?v=), so browsers may cache them for a
# year (vercel.json) and still get a rebuilt map right away.
MAP_FILES=['land','surface','roads','streets','rails']
h=hashlib.sha256()
for f in MAP_FILES:h.update((U/'map-data'/'data'/f'{f}.json').read_bytes())
MAP_VERSION=h.hexdigest()[:10]
for f in ['index.html','style.css','icon.svg','og.png','robots.txt','sitemap.xml']:
 src=U/'place-explorer'/f
 if not src.exists():continue
 if f in('index.html','robots.txt','sitemap.xml'):(D/f).write_text(src.read_text(encoding='utf-8').replace('%SITE_URL%',SITE).replace('%MAP_VERSION%',MAP_VERSION),encoding='utf-8')
 else:shutil.copy(src,D/f)
for unit in sorted(U.iterdir()):
 if (unit/'src').is_dir():shutil.copytree(unit/'src',D/'units'/unit.name/'src')
shutil.copytree(U/'map-data'/'data',D/'data')
shutil.copytree(R/'third_party'/'maplibre',D/'vendor')
# Deploys upload dist/ only, so the root vercel.json's routing and headers go along as dist/vercel.json. Its build
# settings stay behind: dist/ is already built, and Vercel would try to run the build inside it.
cfg=json.loads((R/'vercel.json').read_text(encoding='utf-8'))
(D/'vercel.json').write_text(json.dumps({k:v for k,v in cfg.items() if k not in('buildCommand','outputDirectory')},indent=2)+'\n',encoding='utf-8')
n=sum(1 for p in D.rglob('*') if p.is_file())
print(f"built dist/: {n} files, map version {MAP_VERSION}")
