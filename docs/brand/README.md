# Piñata logo

The logo is a thick tilde in five colors, joined by S-curve cuts. With the name, it sits above the n of "pinata" set in Avenir Next Demi Bold.

| File | Use |
|---|---|
| `pinata-logo.svg` | Logo alone, in color |
| `pinata-logo-name.svg` | Logo with the name, on light backgrounds |
| `pinata-logo-name-white.svg` | Logo with the name, on dark backgrounds |
| `pinata-logo-ink.svg`, `pinata-logo-white.svg` | Logo alone, one color |
| `pinata-logo-name-ink.svg`, `pinata-logo-name-mono-white.svg` | Logo with the name, one color |
| `../../web/public/favicon.svg` | Favicon: thicker tilde with straight joins, since the cuts vanish at 16 px |
| `pinata-icon.png` | The favicon at 256 px, for what takes no SVG: the container icon of an Unraid template |

The letters are outlined, so no font is needed to display the files. `preview.html` shows them all.

## Rebuilding

`build_logo.py` writes every file above. It reads Avenir Next from macOS, so it only runs on a Mac:

```bash
python3 -m venv ~/.venvs/pinata-logo && ~/.venvs/pinata-logo/bin/pip install fonttools
~/.venvs/pinata-logo/bin/python docs/brand/build_logo.py
```

Avenir Next ships with macOS under Apple's license. If Piñata becomes a commercial brand, license the font from Monotype.
