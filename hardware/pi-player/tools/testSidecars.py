"""Exercise the extractor and the SDL host's library lookup with overlapping effects."""
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as work:
    root = Path(work)
    library = root / 'pocket'
    library.mkdir()
    ids = ['sandcast', 'maximus']
    (library / 'games.txt').write_text(''.join(f'{id}|{id}|1|game{i}\n' for i, id in enumerate(ids)))

    # One adventure scene with a sound file in slot 7 and a VOC in effect slot 0.
    gam = bytearray(262 + 283 + 2)
    gam[:2] = b'GM'
    struct.pack_into('<HHH', gam, 256, 1, 20, 20)
    struct.pack_into('<H', gam, 262, 10)
    struct.pack_into('<H', gam, 262 + 43 + 7 * 2, 1)
    # A third game comes from a named bundle, independent of its internal ID.
    bundle = library / 'DEMO.GMP'
    meta = b'GMP 1\nbrief|brief|1\n'
    bundle.write_bytes(struct.pack('<4sI32sII', b'GMS1', 1, b'game.txt', 48, len(meta)) + meta)
    for id in [*ids, 'brief']:
        sidecar = library / (id + '.audio') if id in ids else library / 'DEMO.GMP.audio'
        disk = root / id
        disk.mkdir()
        (disk / 'GAME.GAM').write_bytes(gam + b'\0FX.SND\0')
        (disk / 'FX.SND').write_bytes(bytes(2160) + b'CLIP\0')
        (disk / 'CLIP.VOC').write_bytes(id.encode())
        subprocess.run([sys.executable, here / 'audio.py', disk, sidecar], check=True)

    subprocess.run([here.parent / 'build/tests', library], check=True)
