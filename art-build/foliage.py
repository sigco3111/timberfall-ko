# Leaf-cluster cards for the trees, from ambientCG's LeafSet004 (CC0): the six leaves cut out and
# scattered, turned and shaded, along a few twigs on a transparent 512 px card. Writes
# ../public/textures/leaf_cluster.webp (RGBA). python foliage.py
import math, random
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
random.seed(4)
col = Image.open('LeafSet004_1K-JPG_Color.jpg').convert('RGB')
opa = Image.open('LeafSet004_1K-JPG_Opacity.jpg').convert('L')
src = col.copy(); src.putalpha(opa)
W, H = src.size
leaves = []
for r in range(2):
    for c in range(3):
        box = (int(c * W / 3), int(r * H / 2), int((c + 1) * W / 3), int((r + 1) * H / 2))
        leaf = src.crop(box)
        bb = leaf.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
        if bb: leaves.append(leaf.crop(bb))
S = 512
card = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(card)
# Twigs from the bottom middle, fanning up
twigs = []
for k in range(5):
    a = math.radians(-90 + (k - 2) * 24 + random.uniform(-6, 6))
    x0, y0 = S / 2 + random.uniform(-20, 20), S - 10
    L = random.uniform(300, 430)
    pts = [(x0 + math.cos(a) * L * t, y0 + math.sin(a) * L * t) for t in (0, 0.5, 1)]
    twigs.append(pts)
    d.line(pts, fill=(70, 52, 34, 255), width=5)
for i in range(110):
    tw = random.choice(twigs)
    t = random.uniform(0.25, 1.0)
    x = tw[0][0] + (tw[2][0] - tw[0][0]) * t + random.uniform(-55, 55)
    y = tw[0][1] + (tw[2][1] - tw[0][1]) * t + random.uniform(-55, 55)
    leaf = random.choice(leaves)
    s = random.uniform(0.16, 0.27)
    lf = leaf.resize((max(4, int(leaf.width * s)), max(4, int(leaf.height * s))), Image.LANCZOS)
    # Shade: some leaves in their own shadow, a few lit and yellower
    shade = random.uniform(0.55, 1.15)
    rgb = ImageEnhance.Brightness(lf.convert('RGB')).enhance(shade)
    lf = Image.merge('RGBA', (*rgb.split(), lf.getchannel('A')))
    lf = lf.rotate(random.uniform(0, 360), expand=True, resample=Image.BICUBIC)
    card.alpha_composite(lf, (int(x - lf.width / 2), int(y - lf.height / 2)))
# Keep alpha crisp for alpha testing
a = card.getchannel('A').point(lambda v: 255 if v > 110 else 0)
card.putalpha(a)
card.save('../public/textures/leaf_cluster.webp', quality=90)
card.resize((256, 256)).save('leaf_cluster_preview.png')
print('ok', len(leaves))
