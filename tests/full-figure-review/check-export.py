"""Check the single offline GLB, including the desktop silhouette mask and two screen quads."""
import json
from pathlib import Path
import struct

web = Path(__file__).resolve().parents[2] / 'companion/web'
raw = (web/'pet-art/inkpaw-full.glb').read_bytes()
assert not (web/'pet-art/inkpaw-full.glb.js').exists()
assert 'inkpaw-full.glb.js' not in (web/'index.html').read_text()
tag, version, length, json_size, chunk_type = struct.unpack_from('<4sIII4s', raw)
assert (tag, version, length, chunk_type) == (b'glTF', 2, len(raw), b'JSON')
asset = json.loads(raw[20:20+json_size])
bin_size, bin_type = struct.unpack_from('<I4s',raw,20+json_size)
assert bin_type == b'BIN\0' and 28+json_size+bin_size == len(raw)
assert len(asset['buffers']) == 1 and 'uri' not in asset['buffers'][0]
atlas, = asset['images']
assert atlas['mimeType'] == 'image/png'
view = asset['bufferViews'][atlas['bufferView']]
png = 28 + json_size + view.get('byteOffset',0)
assert raw[png:png+8] == b'\x89PNG\r\n\x1a\n'
assert struct.unpack_from('>II',raw,png+16) == (1024,1024)
nodes = asset['nodes']
bound = [n for n in nodes if 'mesh' in n]
assert bound and all('skin' in n for n in bound)
names = {n.get('name') for n in nodes}
tiles = next(n['extras']['coatTiles'] for n in nodes if n.get('name') == 'InkPawRig')
assert {'Head', 'Chin', 'Torso', 'Tail', 'Paw pads.R', 'Paw pads.L'} <= tiles.keys()
for x, y, w, h in tiles.values():
    assert x >= 3 and y >= 3 and x+w+3 <= 1024 and y+h+3 <= 1024
for side in ['L','R']:
    for name in ['ForeUpper','ForeLower','ForePaw','ToeContact']:
        assert name + '.' + side in names
assert {'Mount.Crown','Mount.Collar','Mount.Bib','Mark.Eyes','Mark.Mouth','TailContact'} <= names
joints = {j for s in asset['skins'] for j in s['joints']}
assert 20 <= len(joints) <= 30, len(joints)
assert all('inverseBindMatrices' in s for s in asset['skins'])
main = 0
for node in bound:
    mesh = asset['meshes'][node['mesh']]
    count = 0
    for p in mesh['primitives']:
        assert p.get('mode',4) == 4
        assert {'POSITION','JOINTS_0','WEIGHTS_0'} <= p['attributes'].keys()
        count += asset['accessors'][p['indices']]['count']//3
    name = node['name']
    assert not any(mesh.get('weights', [])), ('non-neutral corrective shapes', name)
    if name in ('Torso','Haunch.L','Haunch.R','Foreleg.L','Foreleg.R','Tail'):
        poses = {'Loaf', 'SideRest', 'BoardRest', 'Reach', 'Crouch'}
        if name != 'Tail':
            poses.update({'Sit','Girth'})
        else:
            poses.update({'Coil', 'Tap', 'ShortTap', 'Plume'})
        if name.startswith('Foreleg.'):
            poses.update({'Splay', 'ToeCurl'})
        assert poses == set(mesh['extras']['targetNames']), name
    if name.startswith(('Iris.','Eye.')):
        assert {'Blink','LookLeft','LookRight','LookUp','LookDown','Dilate','Constrict','EyeSize'} == set(mesh['extras']['targetNames'])
    elif name == 'Head':
        assert mesh['extras']['targetNames'] == ['Open','Yawn']
    elif name.startswith('Whiskers.'):
        assert mesh['extras']['targetNames'] == ['Focus']
    elif name == 'Mouth':
        assert mesh['extras']['targetNames'] == ['Open','Yawn','LipArc']
    main += count
total = 2*main + 4
assert main <= 6000 and total <= 15000, (main,total)
print(f'{len(raw):,} bytes, {len(bound)} meshes, {len(joints)} joints, 1024² atlas, {main} surface triangles, {total} including outlines')
