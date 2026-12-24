"""Check the portable, individually skinned editions with standard Python.

    python tests/breed-models/check-export.py [build root]

No Blender installation or third-party GLB reader is required.
"""
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import struct
import sys

CATS = ('black white orange tuxedo grey calico ragdoll maine siamese devon '
        'golden shaded silver lihua linuBrown linuGold').split()
PARTS = {'Torso', 'Tail', 'Head', 'Mouth'} | {
    name+'.'+side for side in 'LR'
    for name in ('Ear', 'Eye', 'Iris', 'Whiskers', 'Haunch', 'Foreleg', 'HindPaw')}
PINS = {'Mark.Eyes', 'Mark.Mouth', 'Mount.Collar', 'Mount.Bib', 'Mount.Crown', 'TailContact'}
FACE = {'Blink', 'LookLeft', 'LookRight', 'LookUp', 'LookDown', 'Dilate', 'Constrict', 'EyeSize'}
BODY = {'Loaf', 'SideRest', 'BoardRest', 'Crouch', 'Reach'}
FORM = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}
LENGTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def expected_shapes(part):
    if part.startswith(('Eye.', 'Iris.')):
        return FACE
    if part == 'Tail':
        return BODY | {'Coil', 'Tap', 'ShortTap', 'Plume'}
    if part.startswith('Foreleg.'):
        return BODY | {'Sit', 'Girth', 'Splay', 'ToeCurl'}
    if part == 'Torso' or part.startswith('Haunch.'):
        return BODY | {'Sit', 'Girth'}
    if part == 'Head':
        return {'Open', 'Yawn'}
    if part == 'Whiskers.L':
        return {'Focus'}
    if part == 'Whiskers.R':
        return {'Focus', 'Brush'}
    if part == 'Mouth':
        return {'Open', 'Yawn', 'LipArc'}
    return set()


def validate(root, name):
    source = root / 'assets/blender/breeds' / (name+'.blend')
    assert source.is_file() and source.stat().st_size > 0, source
    path = root / 'companion/web/pet-art/figures' / (name+'.glb')
    raw = path.read_bytes()
    tag, version, size, length, kind = struct.unpack_from('<4sIII4s', raw)
    assert (tag, version, size, kind) == (b'glTF', 2, len(raw), b'JSON'), name
    data = json.loads(raw[20:20+length])
    binary_length, kind = struct.unpack_from('<I4s', raw, 20+length)
    binary = memoryview(raw)[28+length:]
    assert kind == b'BIN\0' and len(binary) == binary_length
    assert len(data['buffers']) == 1 and 'uri' not in data['buffers'][0]

    def view(index):
        item = data['bufferViews'][index]
        offset = item.get('byteOffset', 0)
        assert offset+item['byteLength'] <= len(binary)
        return binary[offset:offset+item['byteLength']]

    def rows(index):
        item = data['accessors'][index]
        buf = data['bufferViews'][item['bufferView']]
        raw = view(item['bufferView'])
        layout = struct.Struct('<'+FORM[item['componentType']]*LENGTH[item['type']])
        stride = buf.get('byteStride', layout.size)
        for i in range(item['count']):
            yield layout.unpack_from(raw, i*stride+item.get('byteOffset', 0))

    atlas, = data['images']
    assert atlas['mimeType'] == 'image/png'
    pixels = view(atlas['bufferView'])
    assert pixels[:8] == b'\x89PNG\r\n\x1a\n'
    assert struct.unpack_from('>II', pixels, 16) == (1024, 1024)
    assert len(data['materials']) == 2 and len(data['textures']) == 1
    nodes = data['nodes']
    names = {n.get('name') for n in nodes}
    rig = next(n['extras'] for n in nodes if n.get('name') == 'InkPawRig')
    assert rig['breed'] == name and rig['inkpawActions']
    assert PINS <= names
    assert all(.43 < k < 1.27 for k in rig['neckFit'])
    assert {'Head', 'Chin', 'Torso', 'Tail', 'Paw pads.R', 'Paw pads.L'} <= rig['coatTiles'].keys()
    iris = next(m for m in data['materials'] if m['name'] == 'InkPaw Iris')
    rgb = iris['pbrMetallicRoughness']['baseColorFactor']
    linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
              for v in (n/255 for n in bytes.fromhex(rig['breedPalette']['eye'][1:]))]
    assert max(abs(a-b) for a, b in zip(linear, rgb)) < 1.e-5, (name, linear, rgb)
    for side in 'LR':
        assert all(j+'.'+side in names for j in ('ForeUpper', 'ForeLower', 'ForePaw', 'ToeContact'))
    parts = {n['name']: n for n in nodes if 'mesh' in n}
    assert set(parts) == PARTS, set(parts) ^ PARTS
    triangles = 0
    fingerprints = {'atlas': sha256(pixels).digest()}
    for part, node in parts.items():
        skin = data['skins'][node['skin']]
        assert 'inverseBindMatrices' in skin and 20 <= len(skin['joints']) <= 30
        mesh = data['meshes'][node['mesh']]
        assert not any(mesh.get('weights', ()))
        shapes = mesh.get('extras', {}).get('targetNames', [])
        assert set(shapes) == expected_shapes(part), (name, part, shapes)
        primitive, = mesh['primitives']
        assert primitive.get('mode', 4) == 4
        attrs = primitive['attributes']
        assert {'POSITION', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'} <= attrs.keys()
        pos = list(rows(attrs['POSITION']))
        assert all(math.isfinite(x) for point in pos for x in point)
        assert all(abs(sum(w)-1) < .0001 for w in rows(attrs['WEIGHTS_0']))
        assert all(max(j) < len(skin['joints']) for j in rows(attrs['JOINTS_0']))
        assert all(0 < u < 1 for texel in rows(attrs['TEXCOORD_0']) for u in texel)
        assert all(i < len(pos) for i, in rows(primitive['indices']))
        indices = data['accessors'][primitive['indices']]['count']
        assert indices % 3 == 0
        triangles += indices//3
        assert len(primitive.get('targets', [])) == len(shapes)
        for key, target in zip(shapes, primitive.get('targets', [])):
            delta = data['accessors'][target['POSITION']]
            assert delta['count'] == len(pos)
            assert any(delta['min']+delta['max']), (name, part, key)
        positions = data['accessors'][attrs['POSITION']]
        fingerprints[part] = sha256(view(positions['bufferView'])).digest()
    assert triangles <= 6000
    print(f'{name:10s}  {triangles} tris   {size:9,d} bytes')
    return fingerprints


def main():
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
    unique = defaultdict(dict)
    for name in CATS:
        printed = validate(root, name)
        for key in ('Head', 'Ear.L', 'Eye.R', 'Mouth', 'Torso', 'Tail', 'atlas'):
            first = unique[key].setdefault(printed[key], name)
            assert first == name, (key, first, name)
    print(f'{len(CATS)} unique sculpts • skin, corrective poses, pigments and atlas checked')


if __name__ == '__main__':
    main()
