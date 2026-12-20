"""Génère les icônes et l'écran de démarrage de l'appli Android à partir
des icônes de la PWA (static/assets/icons). À relancer si l'icône change :

    python scripts/android-assets.py      (depuis sveltekit/, avec Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / 'static/assets/icons'
RES = ROOT / 'android/app/src/main/res'
GREEN = (26, 71, 42, 255)  # #1a472a, fond de l'appli
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

maskable = Image.open(ICONS / 'icon-512-maskable.png').convert('RGBA')
plain = Image.open(ICONS / 'icon-512.png').convert('RGBA')


def resized(img, size):
    return img.resize((size, size), Image.LANCZOS)


for name, k in DENSITIES.items():
    out = RES / f'mipmap-{name}'
    # Icône adaptative (Android 8+) : calque de 108 dp dont seul le centre
    # (66 dp) est sûr d'être visible. La zone sûre de l'icône « maskable »
    # (80 %) est donc ramenée à 66 dp : l'icône fait 82,5 dp sur 108.
    layer = round(108 * k)
    fg = Image.new('RGBA', (layer, layer), GREEN)
    inner = round(layer * 82.5 / 108)
    fg.alpha_composite(resized(maskable, inner), ((layer - inner) // 2,) * 2)
    fg.save(out / 'ic_launcher_foreground.png')

    # Icônes classiques (carrée arrondie et ronde), pour les lanceurs qui
    # n'utilisent pas l'icône adaptative.
    size = round(48 * k)
    icon = resized(maskable, size)
    for file, radius in (('ic_launcher.png', size // 6), ('ic_launcher_round.png', size // 2)):
        mask = Image.new('L', (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius, fill=255)
        shaped = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        shaped.paste(icon, (0, 0), mask)
        shaped.save(out / file)

# Écran de démarrage : fond vert, logo centré (35 % du petit côté).
for path in RES.glob('drawable*/splash.png'):
    w, h = Image.open(path).size
    splash = Image.new('RGBA', (w, h), GREEN)
    logo = round(min(w, h) * 0.35)
    splash.alpha_composite(resized(plain, logo), ((w - logo) // 2, (h - logo) // 2))
    splash.convert('RGB').save(path)

print('Icônes et écrans de démarrage générés dans', RES)
