#!/usr/bin/env python3
"""Generate all self-made textures for 谜底黑胶 tribute (v3). No third-party assets."""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'))
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

S = 1024
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
c0 = (S - 1) / 2
dx = (xx - c0) / (S / 2)
dy = (yy - c0) / (S / 2)
rad = np.sqrt(dx * dx + dy * dy)
theta = np.arctan2(dy, dx)
edge_alpha = np.clip((0.992 - rad) / 0.012, 0, 1)


def save_rgba(rgb, alpha, name, quality=82):
    """rgb: HxWx3 float 0..255 (or uint8); alpha: HxW float 0..255"""
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    a = np.clip(alpha, 0, 255).astype(np.uint8)
    img = Image.fromarray(np.dstack([rgb, a]), 'RGBA')
    path = os.path.join(OUT, name)
    if name.endswith('.webp'):
        img.save(path, 'WEBP', quality=quality, method=6)
    else:
        img.save(path, optimize=True)
    print(' wrote', name, os.path.getsize(path))


def gray_img(lum, name, quality=82, alpha=None):
    lum = np.clip(lum, 0, 1) * 255
    rgb = np.stack([lum, lum, lum], -1)
    save_rgba(rgb, edge_alpha * 255 if alpha is None else alpha, name, quality)


# ---------------------------------------------------------------- noise utils
def smooth_noise(size, cells, seed):
    g = np.random.default_rng(seed).random((cells + 1, cells + 1)).astype(np.float32)
    z = ndimage.zoom(g, size / cells, order=3, mode='nearest')
    return np.clip(z[:size, :size], 0, 1)


def fbm(size, base=4, octaves=5, seed=0, gain=0.5):
    out = np.zeros((size, size), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        cells = max(2, base * (2 ** o))
        out += smooth_noise(size, min(cells, size // 2), seed + o * 17) * amp
        tot += amp
        amp *= gain
    return out / tot


# ---------------------------------------------------------------- vinyl record
def record_fields():
    """shared groove / sheen fields for vinyl textures"""
    rg = np.clip((rad - 0.265) / (0.975 - 0.265), 0, 1)
    warp = (fbm(S, 2, 3, 11) - 0.5) * 0.22
    phase = rg * 305.0 + warp
    rings = 0.5 + 0.5 * np.cos(phase * 2 * np.pi)
    rings_fine = 0.5 + 0.5 * np.cos(phase * 2 * np.pi * 2.63 + 0.4)
    band = 0.6 + 0.4 * (np.floor(rg * 23) % 2)
    in_groove = np.clip((rad - 0.268) / 0.008, 0, 1) * np.clip((0.985 - rad) / 0.012, 0, 1)
    return rings, rings_fine, band, in_groove


def fan(th0, width):
    d = np.angle(np.exp(1j * (theta - th0)))
    return np.exp(-(d / width) ** 2)


def make_record_classic():
    rings, rings_fine, band, in_groove = record_fields()
    lum = 0.036 + 0.020 * (1 - rad)
    lum += in_groove * (rings * 0.036 + rings_fine * 0.012) * band
    lum += (rng.random((S, S)).astype(np.float32) - 0.5) * 0.012
    # specular fans
    th1 = -2.24
    sheen = (fan(th1, 0.40) * 1.0 + fan(th1 + np.pi, 0.34) * 0.85 +
             fan(th1 + 0.66, 0.18) * 0.45 + fan(th1 + np.pi + 0.5, 0.16) * 0.30 +
             fan(th1 - 0.55, 0.22) * 0.22)
    radial = np.clip((rad - 0.27) / 0.07, 0, 1) * np.clip((0.99 - rad) / 0.045, 0, 1)
    spec = sheen * radial * (0.25 + 0.09 * rings) * in_groove
    lum += spec * 0.92
    # fine radial needle highlights inside the fans (like light catching grooves)
    needles = (np.abs(np.sin(theta * 110 + np.sin(theta * 7) * 1.6 + ndimage.gaussian_filter(rng.random((S, S)).astype(np.float32), 1.2) * 3)) ** 22)
    lum += needles * sheen * radial * 0.11
    lum += (ndimage.gaussian_filter(rng.random((S, S)).astype(np.float32), 0.6) - 0.5) * sheen * radial * 0.10
    # edge rim light
    lum += np.exp(-((rad - 0.982) / 0.011) ** 2) * 0.20
    # soft dark outer edge
    lum *= np.clip((1.0 - rad) / 0.01, 0, 1) * 0.5 + 0.5
    # label area flat
    lab = np.clip((0.275 - rad) / 0.02, 0, 1)
    lum = lum * (1 - lab) + 0.022 * lab
    lum = np.clip(lum, 0, 1)
    gray_img(lum, 'record_classic.webp', 84)


def make_record_base():
    """grooved base layer used by colourful styles (soft-light / overlay / multiply)"""
    rings, rings_fine, band, in_groove = record_fields()
    lum = 0.175 + 0.045 * (1 - rad)
    lum += in_groove * (rings * 0.075 + rings_fine * 0.025) * band
    lum += (rng.random((S, S)).astype(np.float32) - 0.5) * 0.02
    # gentle radial sheen (weaker)
    th1 = -2.1
    sheen = fan(th1, 0.5) * 0.7 + fan(th1 + np.pi, 0.45) * 0.55
    radial = np.clip((rad - 0.27) / 0.08, 0, 1) * np.clip((0.985 - rad) / 0.05, 0, 1)
    lum += sheen * radial * 0.085 * (0.5 + 0.6 * rings)
    lum += np.exp(-((rad - 0.975) / 0.02) ** 2) * 0.07
    lab = np.clip((0.275 - rad) / 0.02, 0, 1)
    lum = lum * (1 - lab) + 0.12 * lab
    gray_img(np.clip(lum, 0, 1), 'record_base.webp', 80)


# ---------------------------------------------------------------- splash masks
def make_splat():
    SS = 2048
    m = Image.new('L', (SS, SS), 0)
    d = ImageDraw.Draw(m)
    rr = random.Random(41)
    C = SS / 2
    Rmax = SS * 0.495
    sc = SS / 2048

    def streak(a0, r0, r1, w0, w1, jag, alpha=255):
        n = 52
        left, right = [], []
        for i in range(n + 1):
            t = i / n
            rr_ = r0 + (r1 - r0) * t
            w = max(0.4, w0 * (1 - t) ** 1.25 + w1 * t)
            aa = a0 + math.sin(t * 6.5 + a0 * 7) * jag * (0.3 + t)
            x = C + math.cos(aa) * rr_
            y = C + math.sin(aa) * rr_
            nx, ny = -math.sin(aa), math.cos(aa)
            left.append((x + nx * w / 2, y + ny * w / 2))
            right.append((x - nx * w / 2, y - ny * w / 2))
        d.polygon(left + right[::-1], fill=alpha)

    # thick splats
    for k in range(78):
        a = rr.uniform(0, 2 * math.pi)
        if rr.random() < 0.34:
            r1 = Rmax * rr.uniform(0.78, 1.0)
        else:
            r1 = Rmax * rr.uniform(0.32, 0.9)
        w0 = rr.uniform(34, 118) * sc
        streak(a, Rmax * rr.uniform(0.01, 0.08), r1, w0, 1.4, rr.uniform(0.015, 0.05))
        # droplets along / beyond the tip
        for j in range(rr.randint(1, 4)):
            tt = rr.uniform(0.5, 1.03)
            rd = rr.uniform(5, 24) * sc
            px = C + math.cos(a) * r1 * tt
            py = C + math.sin(a) * r1 * tt
            d.ellipse((px - rd * 1.5, py - rd * 0.8, px + rd * 1.5, py + rd * 0.8), fill=255)
    # thin rays
    for k in range(110):
        a = rr.uniform(0, 2 * math.pi)
        streak(a, Rmax * rr.uniform(0.02, 0.12), Rmax * rr.uniform(0.4, 1.0),
               rr.uniform(5, 16) * sc, 0.6, rr.uniform(0.015, 0.05))
    # scattered droplets
    for k in range(110):
        a = rr.uniform(0, 2 * math.pi)
        rd = Rmax * math.sqrt(rr.uniform(0.03, 0.97))
        q = rr.uniform(1.4, 6.0) * sc
        px = C + math.cos(a) * rd
        py = C + math.sin(a) * rd
        d.ellipse((px - q * 1.6, py - q, px + q * 1.6, py + q), fill=255)
    m = m.resize((S, S), Image.LANCZOS)
    arr = np.array(m).astype(np.float32)
    arr = ndimage.gaussian_filter(arr, 1.1)
    arr = np.clip(arr * (0.78 + 0.34 * fbm(S, 14, 3, 5)) * edge_alpha, 0, 255)
    rgb = np.full((S, S, 3), 18, np.float32)
    save_rgba(rgb, arr, 'pattern_splat.webp', 78)


def make_burst():
    SS = 2048
    m = Image.new('L', (SS, SS), 0)
    d = ImageDraw.Draw(m)
    rr = random.Random(133)
    C = SS / 2
    Rmax = SS * 0.492
    sc = SS / 2048
    for k in range(230):
        a = rr.uniform(0, 2 * math.pi)
        r0 = Rmax * rr.uniform(0.02, 0.16)
        r1 = Rmax * rr.uniform(0.32, 1.02)
        w0 = rr.uniform(2.4, 8.0) * sc
        n = 26
        left, right = [], []
        for i in range(n + 1):
            t = i / n
            rr_ = r0 + (r1 - r0) * t
            w = max(0.35, w0 * (1 - t) ** 1.15 + 0.4 * sc)
            x = C + math.cos(a) * rr_
            y = C + math.sin(a) * rr_
            nx, ny = -math.sin(a), math.cos(a)
            left.append((x + nx * w / 2, y + ny * w / 2))
            right.append((x - nx * w / 2, y - ny * w / 2))
        d.polygon(left + right[::-1], fill=255)
    for k in range(140):
        a = rr.uniform(0, 2 * math.pi)
        rd = Rmax * rr.uniform(0.15, 1.0)
        q = rr.uniform(1.0, 4.8) * sc
        px = C + math.cos(a) * rd
        py = C + math.sin(a) * rd
        d.ellipse((px - q * 1.4, py - q, px + q * 1.4, py + q), fill=255)
    m = m.resize((S, S), Image.LANCZOS)
    arr = np.array(m).astype(np.float32)
    arr = ndimage.gaussian_filter(arr, 1.0)
    arr = np.clip(arr * edge_alpha * 1.05, 0, 255)
    rgb = np.full((S, S, 3), 255, np.float32)
    save_rgba(rgb, arr, 'pattern_burst.webp', 78)


def make_marble():
    n = S
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    w1 = fbm(n, 3, 5, 21) - 0.5
    w2 = fbm(n, 3, 5, 33) - 0.5
    u = x - 0.5 + 0.42 * w1
    v = y - 0.5 + 0.42 * w2
    angle = (fbm(n, 2, 3, 55) - 0.5) * 2.6
    ru = np.cos(angle) * u - np.sin(angle) * v
    rv = np.sin(angle) * u + np.cos(angle) * v
    field = fbm(n, 4, 5, 99)
    coords = np.stack([(rv * 1.35 + 0.5) * (n - 1), (ru * 1.35 + 0.5) * (n - 1)])
    val = ndimage.map_coordinates(field, coords, order=3, mode='reflect')
    val = (val - val.min()) / (val.max() - val.min() + 1e-6)
    ridge = 1 - np.abs(val * 2 - 1)
    fine = fbm(n, 10, 4, 123)
    lum = 0.58 * val + 0.42 * ridge ** 2.4 + 0.10 * (fine - 0.5)
    lum = np.clip((lum - 0.47) * 3.4, 0, 1)
    lum = ndimage.gaussian_filter(lum, 1.3)
    # soft radial falloff so edges stay airy
    lum *= np.clip((1.03 - rad) / 0.18, 0.35, 1)
    gray_img(lum, 'marble.webp', 80)


def make_noise():
    n = 256
    r = np.random.default_rng(5)
    v = r.normal(0, 1, (n, n)).astype(np.float32)
    v = ndimage.gaussian_filter(v, 0.45)
    alpha = np.clip(np.abs(v) * 78 - 8, 0, 120)
    lum = np.where(v > 0, 255.0, 0.0).astype(np.float32)
    rgb = np.stack([lum, lum, lum], -1)
    save_rgba(rgb, alpha, 'noise.png')


# ---------------------------------------------------------------- spindle
def make_spindle():
    n = 96
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    c = (n - 1) / 2
    u = (x - c) / (n / 2)
    v = (y - c) / (n / 2)
    rr = np.sqrt(u * u + v * v)
    alpha = np.clip((1.0 - rr) / 0.05, 0, 1)
    inner = np.clip((0.74 - rr) / 0.05, 0, 1)
    g = np.clip(0.55 - 0.55 * u - 0.55 * v, 0.04, 1)
    val = 0.07 + inner * (0.20 + 0.72 * g)
    # rim highlight
    val += np.clip((rr - 0.86) / 0.1, 0, 1) * (1 - np.clip((rr - 0.97) / 0.03, 0, 1)) * 0.10
    rgb = np.stack([val * 250, val * 253, val * 258], -1)
    save_rgba(rgb, alpha * 255, 'spindle.png')


# ---------------------------------------------------------------- arm
def make_arm(name, kind):
    SS = 2
    W, H = 548 * SS, 1828 * SS
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    if kind == 'black':
        mount_top, mount_bot = (58, 59, 63), (22, 22, 25)
        head_top, head_bot = (46, 47, 52), (10, 10, 13)
        shaft = [(0.0, (40, 41, 44)), (0.16, (96, 97, 102)), (0.36, (236, 237, 240)), (0.52, (176, 177, 183)), (0.78, (74, 75, 80)), (1.0, (28, 29, 32))]
        collar = ((44, 45, 49), (12, 12, 15))
    elif kind == 'white':
        mount_top, mount_bot = (255, 253, 248), (214, 209, 199)
        head_top, head_bot = (252, 249, 242), (196, 190, 178)
        shaft = [(0.0, (150, 145, 136)), (0.18, (208, 203, 192)), (0.36, (255, 255, 252)), (0.55, (238, 234, 225)), (0.78, (196, 190, 178)), (1.0, (132, 127, 118))]
        collar = ((238, 234, 225), (168, 162, 150))
    else:  # pureblack
        mount_top, mount_bot = (36, 37, 39), (10, 10, 11)
        head_top, head_bot = (32, 33, 36), (6, 6, 7)
        shaft = [(0.0, (8, 8, 9)), (0.2, (24, 24, 26)), (0.38, (52, 52, 56)), (0.55, (30, 30, 33)), (0.8, (16, 16, 17)), (1.0, (5, 5, 6))]
        collar = ((28, 28, 31), (6, 6, 7))

    def px(v):
        return v * SS

    # ---- shaft (cylinder gradient) ----
    x0, x1, y0, y1 = 322, 382, 250, 1400
    w = px(x1 - x0)
    h = px(y1 - y0)
    shaft_img = Image.new('RGBA', (w, h))
    sd = ImageDraw.Draw(shaft_img)
    for i in range(w):
        t = i / (w - 1)
        # find gradient color
        for k in range(len(shaft) - 1):
            if shaft[k][0] <= t <= shaft[k + 1][0]:
                a, ca = shaft[k]
                b, cb = shaft[k + 1]
                f = (t - a) / (b - a)
                col = tuple(int(ca[j] + (cb[j] - ca[j]) * f) for j in range(3))
                break
        sd.line([(i, 0), (i, h)], fill=col + (255,))
    # subtle vertical shading (darker at very top under housing, tiny noise)
    arr = np.array(shaft_img).astype(np.float32)
    nz = np.random.default_rng(3).normal(0, 1, (h, w, 1)).astype(np.float32) * 3.5
    arr[:, :, :3] = np.clip(arr[:, :, :3] + nz, 0, 255)
    shaft_img = Image.fromarray(arr.astype(np.uint8), 'RGBA')
    img.alpha_composite(shaft_img, (px(x0), px(y0)))

    d = ImageDraw.Draw(img)

    def rr_grad(box, r, top, bot, outline=None, outline_w=1.5, hi=None):
        """rounded rect with vertical gradient + optional top-left bevel highlight"""
        b = [px(v) for v in box]
        w_, h_ = int(b[2] - b[0]), int(b[3] - b[1])
        grad = Image.new('RGBA', (w_, h_))
        gd = ImageDraw.Draw(grad)
        for i in range(h_):
            t = i / max(1, h_ - 1)
            col = tuple(int(top[j] + (bot[j] - top[j]) * t) for j in range(3))
            gd.line([(0, i), (w_, i)], fill=col + (255,))
        mask = Image.new('L', (w_, h_), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, w_ - 1, h_ - 1], radius=px(r), fill=255)
        img.paste(grad, (int(b[0]), int(b[1])), mask)
        if hi:
            # top-left inner highlight stroke
            hd = ImageDraw.Draw(img)
            hl = Image.new('RGBA', img.size, (0, 0, 0, 0))
            hld = ImageDraw.Draw(hl)
            hld.rounded_rectangle([b[0] + px(2), b[1] + px(2), b[2] - px(2), b[3] - px(2)], radius=px(max(2, r - 2)), outline=hi + (110,), width=int(px(2)))
            # fade highlight by compositing only top part
            crop = hl.crop((int(b[0]), int(b[1]), int(b[2]), int(b[3])))
            cm = np.array(crop).astype(np.float32)
            yy_ = np.linspace(1, 0, cm.shape[0])[:, None]
            cm[:, :, 3] *= (yy_ ** 1.5) * 0.9
            img.alpha_composite(Image.fromarray(cm.astype(np.uint8), 'RGBA'), (int(b[0]), int(b[1])))

    # ---- collar (just above headshell) ----
    rr_grad((298, 1380, 404, 1490), 16, collar[0], collar[1], hi=(255, 255, 255))

    # ---- housing above shaft ----
    rr_grad((284, 168, 424, 336), 28, head_top, head_bot, hi=(255, 255, 255))

    # ---- headshell (tapered, leaning left) ----
    head = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(head)
    body_pts = [(300, 1462), (402, 1462), (418, 1546), (372, 1618), (262, 1622), (232, 1560), (262, 1500)]
    body_pts = [(px(x), px(y)) for x, y in body_pts]
    # vertical-ish gradient fill via mask
    grad = Image.new('RGBA', (W, H))
    gd = ImageDraw.Draw(grad)
    y0h, y1h = px(1462), px(1622)
    for i in range(int(y0h), int(y1h) + 1):
        t = (i - y0h) / max(1, (y1h - y0h))
        col = tuple(int(head_top[j] + (head_bot[j] - head_top[j]) * t) for j in range(3))
        gd.line([(0, i), (W, i)], fill=col + (255,))
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).polygon(body_pts, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(px(1.2)))
    head.paste(grad, (0, 0), mask)
    hd = ImageDraw.Draw(head)
    # top highlight edge along upper-left of headshell
    hd.line([(px(306), px(1470)), (px(396), px(1470))], fill=(255, 255, 255, 70), width=int(px(2.2)))
    hd.line([(px(268), px(1504)), (px(248), px(1552))], fill=(255, 255, 255, 42), width=int(px(2)))
    # cartridge block inside
    cart = [(308, 1510), (386, 1510), (392, 1560), (356, 1600), (296, 1598), (282, 1560)]
    cart = [(px(x), px(y)) for x, y in cart]
    ImageDraw.Draw(head).polygon(cart, fill=(12, 12, 14, 255) if kind != 'white' else (210, 204, 192, 255))
    hd = ImageDraw.Draw(head)
    hd.line([(px(312), px(1518)), (px(382), px(1518))], fill=(255, 255, 255, 40), width=int(px(1.6)))
    # finger lift
    hd.line([(px(414), px(1548)), (px(436), px(1582))], fill=(200, 200, 206, 255) if kind == 'black' else (235, 231, 222, 255) if kind == 'white' else (40, 40, 44, 255), width=int(px(5)))
    # stylus
    hd.polygon([(px(292), px(1606)), (px(310), px(1606)), (px(301), px(1628))], fill=(228, 228, 232, 255))
    img.alpha_composite(head)

    # ---- bearing housing over shaft ----
    rr_grad((286, 182, 426, 330), 30, mount_top, mount_bot, hi=(255, 255, 255))

    # ---- big mount block ----
    rr_grad((150, 106, 412, 246), 30, mount_top, mount_bot, hi=(255, 255, 255))
    # raised detail bar
    rr_grad((198, 122, 368, 188), 14, tuple(min(255, c + 16) for c in mount_top), mount_bot, hi=(255, 255, 255))

    # ---- top knob ----
    rr_grad((178, 40, 308, 148), 20, mount_top, mount_bot, hi=(255, 255, 255))

    # subtle grain over whole image
    arr = np.array(img).astype(np.float32)
    nz = np.random.default_rng(9).normal(0, 1, arr.shape[:2]).astype(np.float32) * 4.0
    arr[:, :, :3] = np.clip(arr[:, :, :3] + nz[..., None], 0, 255)
    img = Image.fromarray(arr.astype(np.uint8), 'RGBA')

    # downsample
    img = img.resize((548, 1828), Image.LANCZOS)
    path = os.path.join(OUT, name)
    img.save(path)
    print(' wrote', name, os.path.getsize(path))


# ---------------------------------------------------------------- base plates
def make_base(name, top, bot, grain=7.0, glass=False):
    W, H = 424, 616
    SS = 2
    w, h = W * SS, H * SS
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([px0 := 12 * SS, 10 * SS, w - 12 * SS, h - 10 * SS], radius=192 * SS, fill=255)
    img = np.zeros((h, w, 4), np.float32)
    ys = np.linspace(0, 1, h)[:, None]
    xs = np.linspace(0, 1, w)[None, :]
    # diagonal light: top-left brighter
    t = np.clip(ys * 0.78 + xs * 0.22, 0, 1)
    for c in range(3):
        img[:, :, c] = top[c] + (bot[c] - top[c]) * t
    # soft top-left glow
    glow = np.exp(-(((xs - 0.28) ** 2) * 5 + ((ys - 0.16) ** 2) * 9))
    img[:, :, :3] += glow[..., None] * 22
    # noise grain
    r = np.random.default_rng(4)
    nz = ndimage.gaussian_filter(r.normal(0, 1, (h, w)).astype(np.float32), 0.8)
    img[:, :, :3] += nz[..., None] * grain
    # darken bottom / edges
    vign = np.clip(((xs - 0.5) ** 2 + (ys - 0.45) ** 2) * 1.5, 0, 0.35)
    img[:, :, :3] *= (1 - vign[..., None] * 0.35)
    img[:, :, 3] = np.array(mask).astype(np.float32)
    img = np.clip(img, 0, 255).astype(np.uint8)
    out = Image.fromarray(img, 'RGBA').resize((W, H), Image.LANCZOS)
    if glass:
        # frosted glass plate: mostly translucent, subtle border
        arr = np.zeros((h, w, 4), np.float32)
        arr[:, :, :3] = 255
        arr[:, :, 3] = 14 + 10 * (1 - t)
        arr[:, :, 3] *= (np.array(mask) > 128)
        arr[:, :, 3] += glow * 14
        base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA').resize((W, H), Image.LANCZOS)
        # border stroke
        border = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        bd = ImageDraw.Draw(border)
        bd.rounded_rectangle([12 * SS + 2, 10 * SS + 2, w - 12 * SS - 2, h - 10 * SS - 2], radius=190 * SS, outline=(255, 255, 255, 70), width=3 * SS)
        border = border.resize((W, H), Image.LANCZOS)
        base.alpha_composite(border)
        out = base
    # inner emboss contour (subtle)
    if not glass:
        layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        ld.rounded_rectangle([26, 24, W - 26, H - 26], radius=180, outline=(0, 0, 0, 46), width=2)
        ld.rounded_rectangle([27, 25, W - 27, H - 27], radius=180, outline=(255, 255, 255, 26), width=1)
        out.alpha_composite(layer)
    path = os.path.join(OUT, name)
    if name.endswith('.webp'):
        out.save(path, 'WEBP', quality=88, method=6)
    else:
        out.save(path, optimize=True)
    print(' wrote', name, os.path.getsize(path))


# ---------------------------------------------------------------- glow / grain
def make_glow():
    n = 360
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    c = (n - 1) / 2
    u = (x - c) / (n / 2)
    v = (y - c) / (n / 2)
    rr = np.sqrt(u * u + v * v)
    core = np.exp(-(rr / 0.16) ** 2)
    halo = np.exp(-(rr / 0.44) ** 2) * 0.55
    a = np.clip(core * 0.95 + halo, 0, 1)
    r_ = 255 * (0.75 + 0.25 * core)
    g_ = 110 + 120 * core
    b_ = 30 + 60 * core
    rgb = np.stack([r_, g_, b_], -1)
    save_rgba(rgb, a * 255, 'glow.png')


def make_grain():
    n = 256
    r = np.random.default_rng(21)
    v = r.normal(0, 1, (n, n)).astype(np.float32)
    v = ndimage.gaussian_filter(v, 0.5)
    alpha = np.clip(np.abs(v) * 70 + 8, 0, 95)
    lum = np.where(v > 0, 30.0, 4.0).astype(np.float32)
    rgb = np.stack([lum, lum + 1.5, lum + 1.0], -1)
    save_rgba(rgb, alpha, 'grain.webp', 82)


if __name__ == '__main__':
    make_record_classic()
    make_record_base()
    make_splat()
    make_burst()
    make_marble()
    make_noise()
    make_spindle()
    make_arm('arm_black.png', 'black')
    make_arm('arm_white.png', 'white')
    make_arm('arm_pureblack.png', 'pureblack')
    make_base('base_black.webp', (66, 67, 72), (26, 27, 30))
    make_base('base_white.webp', (252, 249, 242), (206, 200, 188))
    make_base('base_orange.webp', (255, 178, 46), (232, 136, 0))
    make_base('base_pureblack.webp', (24, 24, 27), (7, 7, 9), grain=4.0)
    make_base('base_glass.png', (255, 255, 255), (255, 255, 255), glass=True)
    make_glow()
    make_grain()
