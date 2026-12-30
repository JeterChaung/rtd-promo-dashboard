#!/usr/bin/env python3
"""Subset Noto Sans TC to the characters used by the page and the demo data.

Usage: python3 scripts/build_fonts.py path/to/NotoSansTC[wght].ttf   (needs: fonttools brotli)
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sources = [ROOT / 'index.html', *sorted((ROOT / 'js').glob('*.js'))]
chars = {c for p in sources for c in p.read_text(encoding='utf-8') if ord(c) > 0x7E}
subprocess.run([sys.executable, '-m', 'fontTools.subset', sys.argv[1],
                f"--unicodes={','.join(f'{ord(c):X}' for c in sorted(chars))}", '--flavor=woff2',
                f"--output-file={ROOT / 'assets/fonts/noto-sans-tc-subset.woff2'}"], check=True)
print(f'{len(chars)} characters')
