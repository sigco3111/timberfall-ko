# A grass tuft card from ambientCG's Foliage001 and Foliage006 blades (CC0): blades cut out of the
# atlases and fanned from the bottom middle of a 512x256 transparent card, some dry, some shaded.
# Writes ../public/textures/grass_tuft.webp. python grass.py
import random
from PIL import Image, ImageEnhance
random.seed(7)
blades = []
for name in ('Foliage001', 'Foliage006'):
    col = Image.open(f'{name}_1K-JPG_Color.jpg').convert('RGB')
    opa = Image.open(f'{name}_1K-JPG_Opacity.jpg').convert('L')
    src = col.copy(); src.putalpha(opa)
    mask = opa.point(lambda v: 255 if v > 60 else 0)
    W, H = src.size
    # Columns of blades: split by empty columns
    cols = [any(mask.getpixel((x, y)) for y in range(0, H, 4)) for x in range(W)]
    x = 0
    while x < W:
        if cols[x]:
            x0 = x
            while x < W and cols[x]: x += 1
            if x - x0 > 6:
                piece = src.crop((x0, 0, x, H))
                bb = piece.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
                if bb and bb[3] - bb[1] > H * 0.25: blades.append(piece.crop(bb))
        x += 1
print('blades', len(blades))
S = (512, 256)
card = Image.new('RGBA', S, (0, 0, 0, 0))
for i in range(70):
    b = random.choice(blades)
    h = random.uniform(0.55, 1.0) * S[1]
    s = h / b.height
    bl = b.resize((max(3, int(b.width * s * random.uniform(0.6, 1.0))), int(h)), Image.LANCZOS)
    rgb = bl.convert('RGB')
    rgb = ImageEnhance.Brightness(rgb).enhance(random.uniform(0.6, 1.1))
    if random.random() < 0.3: rgb = ImageEnhance.Color(rgb).enhance(0.45)
    bl = Image.merge('RGBA', (*rgb.split(), bl.getchannel('A')))
    bl = bl.rotate(random.uniform(-22, 22), expand=True, resample=Image.BICUBIC, center=(bl.width / 2, bl.height))
    x = int(S[0] / 2 + random.gauss(0, S[0] * 0.17) - bl.width / 2)
    card.alpha_composite(bl, (max(0, min(S[0] - bl.width, x)), S[1] - bl.height))
a = card.getchannel('A').point(lambda v: 255 if v > 100 else 0)
card.putalpha(a)
card.save('../public/textures/grass_tuft.webp', quality=88)
card.save('grass_tuft_preview.png')
