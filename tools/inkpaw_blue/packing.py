"""Reduce the desktop GLB without quantizing positions or joint weights.

The companion also uses the skinned positions on the CPU for picking and
contact shadows. Normals and atlas coordinates are GPU attributes only.
"""
import json
import struct

import numpy as np


def _pad(data, byte):
    return data + byte * (-len(data) % 4)


def compact(path):
    raw = path.read_bytes()
    magic, version, length, size, tag = struct.unpack_from('<4sIII4s', raw)
    if (magic, version, length, tag) != (b'glTF', 2, len(raw), b'JSON'):
        raise ValueError('Expected a Blender GLB 2.0 export')
    doc = json.loads(raw[20:20+size])
    length, tag = struct.unpack_from('<I4s', raw, 20+size)
    if tag != b'BIN\0' or len(doc['buffers']) != 1:
        raise ValueError('Expected one embedded binary buffer')
    binary = memoryview(raw)[28+size:28+size+length]
    attributes = {}
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            for name in ('NORMAL', 'TEXCOORD_0'):
                index = primitive['attributes'][name]
                accessor = doc['accessors'][index]
                attributes[accessor['bufferView']] = (name, accessor)

    output = bytearray()
    offsets = {}
    for index, view in enumerate(doc['bufferViews']):
        start = view.get('byteOffset', 0)
        values = binary[start:start+view['byteLength']]
        if index in attributes:
            name, accessor = attributes[index]
            if (accessor['componentType'] != 5126 or accessor.get('byteOffset', 0) or
                    'byteStride' in view or 'sparse' in accessor):
                raise ValueError(f'Unexpected layout for {name}')
            count = accessor['count']
            data = np.frombuffer(values, dtype='<f4')
            if name == 'NORMAL':
                # VEC3 signed bytes, padded to glTF's 4-byte vertex alignment.
                packed = np.zeros((count, 4), dtype=np.int8)
                packed[:, :3] = np.rint(data.reshape(count, 3).clip(-1, 1)*127)
                view['byteStride'] = 4
                accessor['componentType'] = 5120
            else:
                if data.min() < 0 or data.max() > 1:
                    raise ValueError('Atlas UVs must be in the unit square')
                packed = np.rint(data.reshape(count, 2)*65535).astype('<u2')
                accessor['componentType'] = 5123
            accessor['normalized'] = True
            accessor.pop('min', None)
            accessor.pop('max', None)
            values = packed.tobytes()
        # Mirrored pieces often have identical weights or UVs. Let their
        # distinct views read the same immutable span of the binary buffer.
        if values not in offsets:
            offsets[values] = len(output)
            output.extend(values)
            output.extend(b'\0' * (-len(output) % 4))
        view['byteOffset'] = offsets[values]
        view['byteLength'] = len(values)

    for key in ('extensionsUsed', 'extensionsRequired'):
        doc.setdefault(key, []).append('KHR_mesh_quantization')
    doc['buffers'][0]['byteLength'] = len(output)
    meta = _pad(json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode(), b' ')
    header = struct.pack('<4sIII4s', b'glTF', 2, len(meta)+len(output)+28, len(meta), b'JSON')
    path.write_bytes(header + meta + struct.pack('<I4s', len(output), b'BIN\0') + output)
