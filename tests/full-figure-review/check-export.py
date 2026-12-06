"""Verify that the desktop payload is exactly the self-contained, skinned GLB."""
import base64
import json
from pathlib import Path
import re
import struct

folder = Path(__file__).resolve().parents[2] / 'companion/web/pet-art'
raw = (folder/'inkpaw-full.glb').read_bytes()
script = (folder/'inkpaw-full.glb.js').read_text()
encoded = re.search(r"window\.INKPAW_FULL_GLB='([A-Za-z0-9+/=]+)'", script)
assert encoded and base64.b64decode(encoded[1], validate=True) == raw
tag, version, length, json_size, chunk_type = struct.unpack_from('<4sIII4s', raw)
assert (tag, version, length, chunk_type) == (b'glTF', 2, len(raw), b'JSON')
asset = json.loads(raw[20:20+json_size])
assert len(asset['buffers']) == 1 and 'uri' not in asset['buffers'][0]
assert all('bufferView' in img for img in asset.get('images', []))
nodes = asset['nodes']
bound = [n for n in nodes if 'mesh' in n and 'skin' in n]
assert bound, 'no skinned geometry'
names = {n.get('name') for n in nodes}
for side in ['L','R']:
    for name in ['ForeUpper','ForeLower','ForePaw','ToeContact']:
        assert name + '.' + side in names, name + '.' + side
joints = {j for n in bound for j in asset['skins'][n['skin']]['joints']}
assert len(joints) >= 20, 'expected a full-body armature'
assert all('inverseBindMatrices' in asset['skins'][n['skin']] for n in bound)
for n in bound:
    for primitive in asset['meshes'][n['mesh']]['primitives']:
        assert {'POSITION','JOINTS_0','WEIGHTS_0'} <= primitive['attributes'].keys()
shapes = {k for mesh in asset['meshes'] for k in mesh.get('extras',{}).get('targetNames',[])}
assert any('blink' in s.lower() or 'lid' in s.lower() for s in shapes), shapes
assert any('mouth' in m['name'].lower() and 'Open' in m.get('extras',{}).get('targetNames',[]) for m in asset['meshes']), shapes
print(f'{len(raw):,} bytes, {len(bound)} skinned meshes, {len(joints)} joints, morphs {sorted(shapes)}')
