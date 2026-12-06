"""Check native motion samples from the forepaws.js review driver."""
from pathlib import Path
import json
import math
import sys

root = Path(sys.argv[1])
def samples(scene, count):
    frames = json.loads((root / scene / 'samples.json').read_text())
    assert [f['n'] for f in frames] == list(range(count)), scene + ' capture is incomplete'
    return frames

reach = samples('reach', 90)
recline = samples('recline', 210)
lift = min(frame['palmPitch'] for frame in reach[31:43])
settled = reach[59]['palmPitch']
assert settled - lift > 12, 'Carpus stayed rigid through the reach'
for frame in reach[58:67]:
    assert frame['mouseError'] < .01, 'Pad lost the mouse during the return drag'

# A branch flip moves the elbow almost a forearm length in one 30 Hz step.
# Exclude the deliberately skipped quiet interval at frame 80.
for phase, start, end in [('roll', 95, 163), ('wake', 164, 210)]:
    jump = max(math.dist(a, b) for i in range(start + 1, end)
               for a, b in zip(recline[i - 1]['elbows'], recline[i]['elbows']))
    assert jump < .22, f'{phase}: elbow jumped {jump:.3f} in one frame'
    print(f'{phase} peak elbow step: {jump:.4f}')
print(f'palm pitch: {lift:.1f} to {settled:.1f} degrees')
