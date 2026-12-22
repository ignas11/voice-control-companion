"""Rebuild the exact Windows download and its public update response."""
from pathlib import Path
import base64
import hashlib
import io
import re
import zipfile

root = Path(__file__).resolve().parent.parent
files = ('vox-windows.ps1', 'vox-updates.ps1', 'Iniciar-Vox.cmd', 'LEEME.txt')
updates = (root / 'windows/vox-updates.ps1').read_text()
version = re.search(r"\$VoxWindowsVersion = '(\d+\.\d+\.\d+)'", updates).group(1)
releases = (root / 'src/lib/releases.ts').read_text()
assert re.search(r"windows:\s*\{\s*version: '" + re.escape(version) + "'", releases), 'Windows versions must match'
output = io.BytesIO()
with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
    for name in files:
        info = zipfile.ZipInfo('vox-windows/' + name, date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        archive.writestr(info, (root / 'windows' / name).read_bytes())
package = output.getvalue()
path = root / 'public/downloads/vox-windows.zip'
path.parent.mkdir(parents=True, exist_ok=True)
path.write_bytes(package)
# This is a small, fixed public package, not a growing server-side collection.
module = root / 'src/lib/windows-package.server.ts'
module.write_text('// Rebuilt by python3 scripts/package-windows.py; contains only public distribution files.\n'
                  + f"export const windowsPackageSha256 = '{hashlib.sha256(package).hexdigest()}';\n"
                  + f"export const windowsPackageBase64 = '{base64.b64encode(package).decode()}';\n")
with zipfile.ZipFile(io.BytesIO(package)) as archive:
    assert archive.testzip() is None
print(f'Windows {version}: {len(package)} bytes, {len(files)} verified files')
