"""
Billes génériques du RDS, tirées des vraies billes de l'appli pour en garder
le style (contour, petit reflet, blanc franc) :
  - pleine.png : la 3 repeinte en anthracite, sans numéro ;
  - rayee.png  : la 11, bande anthracite un peu plus étroite, sans numéro ;
  - grise.png  : « n'importe laquelle », la 3 repeinte en gris clair.

Le numéro est effacé et remplacé par l'ombrage de la bille, estimé sur les
pixels de couleur autour (surface polynomiale), ce qui ne laisse pas de tache.

Usage (depuis sveltekit/, avec numpy et Pillow) :
    python3 scripts/rds-balls.py [--band 0.48] [--out static/assets]
"""
import argparse
import numpy as np
from PIL import Image

ASSETS = 'static/assets'
ANTHRACITE = (70, 74, 80)
LIGHT_GREY = (200, 200, 204)
BAND_REAL = 0.57  # demi-hauteur de la bande de la vraie 11, en rayons


def load(name):
    im = np.array(Image.open(f'{ASSETS}/{name}.png').convert('RGBA')).astype(float)
    rgb, a = im[..., :3], im[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1)
    yy, xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
    ball = a > 128
    cy = (yy[ball].min() + yy[ball].max()) / 2
    cx = (xx[ball].min() + xx[ball].max()) / 2
    r = (yy[ball].max() - yy[ball].min()) / 2
    return rgb, a, mx, sat, yy, xx, cy, np.hypot(yy - cy, xx - cx) / r, (yy - cy) / r


def fit(mask, mx, xx, yy):
    """Ombrage lissé : polynôme de degré 3 ajusté sur les pixels du masque."""
    u, v = (xx - xx[mask].mean()) / 100, (yy - yy[mask].mean()) / 100
    X = np.stack([u**i * v**j for i in range(4) for j in range(4 - i)], -1)
    coef, *_ = np.linalg.lstsq(X[mask], mx[mask], rcond=None)
    return X @ coef


def repaint(name, color, disc_r, band=None):
    rgb, a, mx, sat, yy, xx, cy, d, dy = load(name)
    colored = (sat > 0.35) & (a > 0)
    disc = (d < disc_r) & (a > 0)
    if band is not None:  # numéro dans la bande : on l'efface sans mordre sur le blanc
        disc &= np.abs(dy) < BAND_REAL - 0.07
    colored &= ~disc
    ref = np.percentile(mx[colored], 90)
    shade = np.clip(fit(colored, mx, xx, yy) / ref, 0, 1.1)
    out = rgb.copy()
    paint = colored | disc
    if band is not None:
        white = (sat < 0.2) & (mx > 200) & (a > 128) & (np.abs(dy) > BAND_REAL)
        white_shade = np.clip(fit(white, mx, xx, yy), 0, 255)
        # bord de la bande adouci sur ~1 px, comme l'original
        r_px = (yy[a > 128].max() - yy[a > 128].min()) / 2
        t = np.clip((np.abs(dy) - band) * r_px + 0.5, 0, 1)[..., None]
        # bande d'origine, liseré anti-crénelage compris
        inner = (a > 128) & (np.abs(dy) < BAND_REAL + 0.07) & (paint | (mx > 120))
        col = np.array(color)[None, None, :] * shade[..., None]
        wht = np.repeat(white_shade[..., None], 3, -1)
        mix = col * (1 - t) + wht * t
        out[inner] = mix[inner]
        paint &= ~inner
    out[paint] = np.clip(np.array(color)[None, :] * shade[paint][:, None], 0, 255)
    return Image.fromarray(np.dstack([np.clip(out, 0, 255), a]).astype(np.uint8))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--band', type=float, default=0.48, help='demi-hauteur de la bande, en rayons')
    p.add_argument('--out', default=ASSETS)
    args = p.parse_args()
    repaint('bille_3', ANTHRACITE, 0.6).save(f'{args.out}/pleine.png', optimize=True)
    repaint('bille_11', ANTHRACITE, 0.56, band=args.band).save(f'{args.out}/rayee.png', optimize=True)
    repaint('bille_3', LIGHT_GREY, 0.6).save(f'{args.out}/grise.png', optimize=True)


if __name__ == '__main__':
    main()
