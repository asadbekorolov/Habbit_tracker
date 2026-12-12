"""VRM (GLB) ni telefon uchun kichraytirish. Yo'riqnoma: docs/AVATAR_3D.md

  python -I scripts/vrm-optimize.py KIRISH.vrm CHIQISH.vrm [--max-tex 1024] [--cover-torso]

Nima qiladi:
  * ifodalarga (VRMC_vrm.expressions) bog'lanmagan yuz morflarini olib tashlaydi;
  * teksturalarni --max-tex gacha kichraytiradi (ilova baribir 1024 da chizadi),
    eskizni 256 ga;
  * --cover-torso: tana terisi teksturasining gavda qismini to'q mato rangiga
    bo'yaydi (kalta ko'ylak ostidan "ichki futbolka") — maktab auditoriyasi uchun.
Skelet, materiallar, prujina suyaklari va litsenziya meta-ma'lumoti o'zgarmaydi.
Kerak: Python + Pillow."""
import argparse, json, struct, io
from PIL import Image, ImageDraw, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--max-tex', type=int, default=1024)
ap.add_argument('--cover-torso', action='store_true')
ap.add_argument('--thumb-out')
args = ap.parse_args()
src, dst, MAXT, thumb_out = args.src, args.dst, args.max_tex, args.thumb_out


def cover_torso(img):
    """VRoid tana UV xaritasi (standart): gavda — x 0.24..0.76, bo'yin ostidan
    (y ~0.16) ichki kiyim chizig'igacha (y ~0.49). Faqat rang; alfa o'zgarmaydi."""
    w, h = img.size
    rgba = img.convert('RGBA')
    mask = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(mask)
    x0, x1, yb = 0.238 * w, 0.762 * w, 0.50 * h
    n = 48
    top = []
    for i in range(n + 1):  # yoqa: yon tomonda balandroq, o'rtada sal pastroq
        t = i / n
        top.append((x0 + (x1 - x0) * t, (0.150 + 0.030 * (1 - (2 * t - 1) ** 2)) * h))
    d.polygon(top + [(x1, yb), (x0, yb)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(max(1, w // 700)))
    cloth = Image.new('RGBA', (w, h), (24, 26, 30, 255))
    out = Image.composite(cloth, rgba, mask)
    out.putalpha(rgba.getchannel('A'))
    return out if img.mode == 'RGBA' else out.convert(img.mode)


body_skin_images = set()

b = open(src, 'rb').read()
assert b[:4] == b'glTF'
clen = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + clen])
bin0 = 20 + clen + 8
blen = struct.unpack('<I', b[20 + clen:24 + clen])[0]
BIN = b[bin0:bin0 + blen]
assert len(j['buffers']) == 1
bvs, accs = j['bufferViews'], j['accessors']
vrm = j['extensions']['VRMC_vrm']

# 1. Ishlatiladigan morflar (ifodalar bog'langanlari)
keep = {}  # mesh index -> sorted target indices
exprs = vrm.get('expressions', {})
for g in ('preset', 'custom'):
    for e in (exprs.get(g) or {}).values():
        for mb in e.get('morphTargetBinds', []):
            keep.setdefault(j['nodes'][mb['node']]['mesh'], set()).add(mb['index'])
for mi, m in enumerate(j['meshes']):
    n = max((len(p.get('targets', [])) for p in m['primitives']), default=0)
    if not n: continue
    ks = sorted(keep.get(mi, set()))
    def trim(lst): return [lst[i] for i in ks]
    for p in m['primitives']:
        if 'targets' in p:
            p['targets'] = trim(p['targets'])
            if not p['targets']: del p['targets']
        ex = p.get('extras') or {}
        if isinstance(ex.get('targetNames'), list) and len(ex['targetNames']) == n: ex['targetNames'] = trim(ex['targetNames'])
    if isinstance(m.get('weights'), list) and len(m['weights']) == n:
        m['weights'] = trim(m['weights'])
        if not m['weights']: del m['weights']
    ex = m.get('extras') or {}
    if isinstance(ex.get('targetNames'), list) and len(ex['targetNames']) == n: ex['targetNames'] = trim(ex['targetNames'])
    remap = {old: new for new, old in enumerate(ks)}
    for g in ('preset', 'custom'):
        for e in (exprs.get(g) or {}).values():
            for mb in e.get('morphTargetBinds', []):
                if j['nodes'][mb['node']]['mesh'] == mi: mb['index'] = remap[mb['index']]
for n in j['nodes']:
    if 'weights' in n and 'mesh' in n:
        k = sorted(keep.get(n['mesh'], set()))
        n['weights'] = [n['weights'][i] for i in k if i < len(n['weights'])]
        if not n['weights']: del n['weights']

# 2. Ishlatiladigan accessor'lar
assert not j.get('animations'), 'animatsiya bor — qo\'llab-quvvatlanmaydi'
used = []
def use(a):
    if a not in used: used.append(a)
for m in j['meshes']:
    for p in m['primitives']:
        for a in p['attributes'].values(): use(a)
        if 'indices' in p: use(p['indices'])
        for t in p.get('targets', []):
            for a in t.values(): use(a)
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: use(s['inverseBindMatrices'])
used.sort()
amap = {old: new for new, old in enumerate(used)}
for m in j['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: amap[a] for k, a in p['attributes'].items()}
        if 'indices' in p: p['indices'] = amap[p['indices']]
        if 'targets' in p: p['targets'] = [{k: amap[a] for k, a in t.items()} for t in p['targets']]
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
j['accessors'] = [accs[a] for a in used]
assert not any('sparse' in a for a in j['accessors'])

# 3. Rasmlar
thumb = vrm.get('meta', {}).get('thumbnailImage')
if args.cover_torso:
    for mat in j.get('materials', []):
        if 'Body_00_SKIN' not in (mat.get('name') or ''): continue
        refs = [(mat.get('pbrMetallicRoughness') or {}).get('baseColorTexture'),
                ((mat.get('extensions') or {}).get('VRMC_materials_mtoon') or {}).get('shadeMultiplyTexture')]
        for t in refs:
            if t: body_skin_images.add(j['textures'][t['index']]['source'])
    assert body_skin_images, '--cover-torso: Body_00_SKIN materiali topilmadi'
    print('tana terisi rasmlari:', sorted(body_skin_images))
new_img = {}
for i, im in enumerate(j['images']):
    v = bvs[im['bufferView']]
    raw = BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    img = Image.open(io.BytesIO(raw)); img.load()
    if i == thumb and thumb_out: img.save(thumb_out)
    lim = 256 if i == thumb else MAXT
    changed = False
    if i in body_skin_images:
        img = cover_torso(img); changed = True
    if max(img.size) > lim:
        s = lim / max(img.size)
        img = img.resize((max(1, round(img.size[0] * s)), max(1, round(img.size[1] * s))), Image.LANCZOS); changed = True
    if img.mode == 'RGBA' and img.getchannel('A').getextrema() == (255, 255):
        img = img.convert('RGB'); changed = True
    out = io.BytesIO(); img.save(out, 'PNG', optimize=True)
    out = out.getvalue()
    new_img[im['bufferView']] = out if (changed or len(out) < len(raw)) else raw
    im['mimeType'] = 'image/png'

# 4. bufferView'larni qayta yig'ish
vused = []
for a in j['accessors']:
    if 'bufferView' in a and a['bufferView'] not in vused: vused.append(a['bufferView'])
for im in j['images']:
    if im['bufferView'] not in vused: vused.append(im['bufferView'])
vused.sort()
vmap = {old: new for new, old in enumerate(vused)}
chunks, off, nv = [], 0, []
for old in vused:
    v = dict(bvs[old])
    data = new_img.get(old)
    if data is None: data = BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    pad = (-off) % 4
    if pad: chunks.append(b'\0' * pad); off += pad
    v['byteOffset'] = off; v['byteLength'] = len(data); v['buffer'] = 0
    chunks.append(data); off += len(data); nv.append(v)
pad = (-off) % 4
if pad: chunks.append(b'\0' * pad); off += pad
for a in j['accessors']:
    if 'bufferView' in a: a['bufferView'] = vmap[a['bufferView']]
for im in j['images']: im['bufferView'] = vmap[im['bufferView']]
j['bufferViews'] = nv
j['buffers'] = [{'byteLength': off}]
binout = b''.join(chunks)
js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
js += b' ' * ((-len(js)) % 4)
total = 12 + 8 + len(js) + 8 + len(binout)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binout)) + b'BIN\0' + binout)
print(src, len(b), '->', dst, total, 'morphs kept', {k: len(v) for k, v in keep.items()}, 'accessors', len(accs), '->', len(used), 'views', len(bvs), '->', len(nv))
