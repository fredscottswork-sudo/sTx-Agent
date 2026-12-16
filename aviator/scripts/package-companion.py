"""Deterministic, dependency-free desktop ZIP. Explicit source allowlist; no secrets/data."""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public' / 'downloads'
NAME = 'aviator-local-companion.zip'
files = {}
for name in ('package.json', 'package-lock.json', 'README.md', 'Start-Windows.cmd', 'Start-Mac-Linux.sh'):
    files[name] = (ROOT / 'companion-distribution' / name).read_bytes()
for name in ('protocol.ts', 'engine.ts', 'browser.ts', 'server.ts', 'page.ts'):
    key = 'src/lib/companion/' + name
    files[key] = (ROOT / key).read_bytes()
for key in ('src/lib/domain/engine.ts', 'worker/companion/index.ts'):
    files[key] = (ROOT / key).read_bytes()
files['SOURCE-SHA256.json'] = (json.dumps({key: hashlib.sha256(value).hexdigest() for key, value in sorted(files.items())}, indent=2) + '\n').encode()
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for key, value in sorted(files.items()):
        entry = zipfile.ZipInfo('aviator-local-companion/' + key, (1980, 1, 1, 0, 0, 0))
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.external_attr = (0o100755 if key.endswith('.sh') else 0o100644) << 16
        archive.writestr(entry, value)
result = buffer.getvalue()
checksum = (hashlib.sha256(result).hexdigest() + '  ' + NAME + '\n').encode()
if '--check' in sys.argv:
    if not (PUBLIC / NAME).exists() or (PUBLIC / NAME).read_bytes() != result or (PUBLIC / (NAME + '.sha256')).read_bytes() != checksum:
        raise SystemExit('Companion download is stale. Run npm run companion:package.')
    print('Companion ZIP matches its source allowlist.')
else:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / NAME).write_bytes(result)
    (PUBLIC / (NAME + '.sha256')).write_bytes(checksum)
    print(f'Built {NAME}: {len(result)} bytes; no packages, browser binaries, credentials or datasets included.')
