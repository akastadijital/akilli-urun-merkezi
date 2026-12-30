# Demo plakalarının dokuları: tamamen hesapla üretilir, hiçbir fotoğraf kullanılmaz (telifsiz, kurgusal).
# Çalıştırma: blender --background --factory-startup --python scripts/tas/doku.py -- <çıktı klasörü> <doku adı...>
# Çıktı ham RGB (genişlik x yükseklik x 3); scripts/tas/webp.mjs WebP'ye çevirir.
import sys
import numpy as np

W, H = 2000, 1267  # 300 x 190 cm plaka


_ACI = np.arange(65536, dtype=np.float32) * (2 * np.pi / 65536)
_COS, _SIN = np.cos(_ACI), np.sin(_ACI)


def _g(i, j, s):
    """Izgara noktası için rastgele yön (tekrarlanabilir)."""
    n = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + s * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = (n ^ (n >> 16)) & 0xFFFF
    return _COS[n], _SIN[n]


def perlin(x, y, s):
    xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    xf, yf = (x - xi).astype(np.float32), (y - yi).astype(np.float32)
    u, v = xf * xf * xf * (xf * (xf * 6 - 15) + 10), yf * yf * yf * (yf * (yf * 6 - 15) + 10)

    def k(dx, dy):
        a = _g(xi + dx, yi + dy, s)
        return a[0] * (xf - dx) + a[1] * (yf - dy)

    a = k(0, 0) * (1 - u) + k(1, 0) * u
    b = k(0, 1) * (1 - u) + k(1, 1) * u
    return (a * (1 - v) + b * v) * 1.5


def fbm(x, y, s, okt=5, kazanc=0.5):
    t, g, n = 0, 1.0, 0
    for o in range(okt):
        t = t + g * perlin(x * 2**o + 17.3 * o, y * 2**o - 9.1 * o, s + o * 101)
        n += g
        g *= kazanc
    return t / n


def donuk(x, y, s, okt=6, kazanc=0.55):
    """fbm, her katman döndürülmüş: büyük lekelerde ızgara yönü belli olmaz."""
    t, g, n = 0, 1.0, 0
    for o in range(okt):
        c, d = np.cos(0.6 + o * 1.1), np.sin(0.6 + o * 1.1)
        t = t + g * perlin((x * c - y * d) * 2**o + 13.7 * o, (x * d + y * c) * 2**o + 5.3 * o, s + o * 101)
        n += g
        g *= kazanc
    return t / n


def yumusak(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def karis(a, b, m):
    return a + (np.asarray(b, np.float32) - a) * m[..., None]


def renk(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def damar(x, y, s, olcek, bukme, genislik, aci=0.0, esneme=1.0, kopuk=0.5):
    """Bükülmüş gürültünün sıfır çizgisi: gerçek damar gibi incelip kalınlaşan, sönüp yeniden beliren çizgi."""
    c, d = np.cos(aci), np.sin(aci)
    a, b = (x * c + y * d) * olcek, (-x * d + y * c) * olcek * esneme
    wx, wy = fbm(a * 0.55, b * 0.55, s + 7, 6, 0.42), fbm(a * 0.55 + 5.2, b * 0.55 + 1.3, s + 11, 6, 0.42)
    n = perlin(a * 0.8 + bukme * wx, b * 0.8 + bukme * wy, s)
    g = genislik * (0.25 + 2.2 * yumusak(-0.3, 0.5, fbm(x * 2.1, y * 2.1, s + 23, 4)) ** 2)
    # Uzaklığa yakın ölçü: gürültü eğimine bölünür, damar kalınlığı gürültünün hızına bağlı kalmaz.
    gy, gx = np.gradient(n)
    uzak = n / (np.sqrt(gx * gx + gy * gy) + 1.2e-3)
    # Bir yanı keskin, öbür yanı dağılan kenar; damar boyunca kopukluk ve kristal pürüzü.
    keskin = np.exp(-np.abs(uzak) / np.maximum(g, 0.35))
    dagilan = np.exp(-np.abs(uzak) / (g * 7 + 3)) * (uzak > 0) * yumusak(-0.2, 0.4, fbm(x * 3, y * 3, s + 29, 5, 0.6))
    var = yumusak(-0.55 + kopuk, 0.05 + kopuk * 0.8, fbm(x * 1.3, y * 1.3, s + 31, 4) + 0.25)
    puruz = 0.8 + 0.5 * fbm(x * 22, y * 22, s + 37, 4, 0.6)
    return np.clip((0.85 * keskin + 0.4 * dagilan) * var * puruz, 0, 1)


def beyaz(x, y):
    r = np.ones((H, W, 3), np.float32) * renk("#e9eae8")
    bulut = fbm(x * 1.1 + 0.8 * fbm(x, y, 3), y * 1.9, 5, 6)
    r = karis(r, renk("#c3c8ca"), yumusak(-0.05, 0.5, bulut) * 0.75)
    r = karis(r, renk("#8f979b"), damar(x, y, 21, 1.1, 2.2, 8, 0.6, 1.9, 0.3) * 0.75)
    r = karis(r, renk("#7d868b"), damar(x, y, 42, 2.6, 1.9, 2.6, 0.5, 1.7) * 0.6)
    return r


def altin(x, y):
    r = np.ones((H, W, 3), np.float32) * renk("#f0ede7")
    r = karis(r, renk("#dcd8d0"), yumusak(0, 0.5, fbm(x * 1.4, y * 1.4, 9, 6)) * 0.8)
    ana = damar(x, y, 63, 0.75, 2.4, 24, 0.85, 1.7, 0.15)
    r = karis(r, renk("#a9a49b"), ana * 0.6)
    r = karis(r, renk("#b48a4e"), damar(x, y, 63, 0.75, 2.4, 6, 0.85, 1.7, 0.15) * 0.75 * yumusak(-0.3, 0.3, fbm(x * 2, y * 2, 4)))
    r = karis(r, renk("#8d8880"), damar(x, y, 77, 1.7, 1.5, 3, 0.7, 1.4) * 0.5)
    r = karis(r, renk("#c29a5f"), damar(x, y, 91, 2.9, 1.3, 1.4, 1.0) * 0.4)
    return r


def kahve(x, y):
    wx, wy = donuk(x * 1.6, y * 1.6, 13), donuk(x * 1.6 + 8, y * 1.6, 14)
    b = donuk(x * 2.4 + 1.6 * wx, y * 2.4 + 1.6 * wy, 15, 8, 0.68)
    kirik = donuk(x * 7 + 2 * wx, y * 7 + 2 * wy, 16, 6, 0.7)
    r = np.ones((H, W, 3), np.float32) * renk("#553b2c")
    r = karis(r, renk("#8a6549"), yumusak(-0.02, 0.38, b) * 0.9)
    r = karis(r, renk("#2b1b14"), yumusak(0.0, 0.36, -b) * 0.85)
    r = karis(r, renk("#a98362"), yumusak(0.12, 0.4, kirik) * 0.55)
    r = karis(r, renk("#1f130e"), yumusak(0.14, 0.4, -kirik) * 0.5)
    for s, o, g, k in ((31, 1.5, 3.0, 0.9), (37, 3.4, 1.7, 0.75), (43, 5.6, 1.2, 0.6), (55, 0.9, 4.5, 0.9)):
        r = karis(r, renk("#dcc3a0"), damar(x, y, s, o, 2.0, g, s * 0.7, 1.2, 0.25) * k)
    return r


def siyah(x, y):
    r = np.ones((H, W, 3), np.float32) * renk("#14161a")
    r = karis(r, renk("#24272c"), yumusak(-0.1, 0.5, fbm(x * 2, y * 2, 19, 7, 0.6)))
    r = karis(r, renk("#f1efe9"), damar(x, y, 71, 0.95, 2.3, 5.5, 0.75, 1.9, 0.2) * 1.0)
    r = karis(r, renk("#c9c8c4"), damar(x, y, 83, 1.9, 1.4, 1.3, 0.9, 1.4) * 0.62)
    r = karis(r, renk("#8f9196"), damar(x, y, 97, 4.0, 1.1, 0.8, 0.4) * 0.35)
    return r


def yesil(x, y):
    c, d = np.cos(0.5), np.sin(0.5)
    a, b = x * c + y * d, -x * d + y * c
    w = donuk(x * 0.9, y * 0.9, 27, 5)
    akis = donuk(a * 0.9 + 0.5 * w, b * 3.4 + 2.2 * w, 28, 8, 0.66)
    ince = donuk(a * 2.5 + w, b * 15 + 8 * w, 29, 6, 0.65)
    r = np.ones((H, W, 3), np.float32) * renk("#24463a")
    r = karis(r, renk("#5d8d76"), yumusak(0.0, 0.38, akis) * 0.9)
    r = karis(r, renk("#0c1d18"), yumusak(0.0, 0.34, -akis) * 0.9)
    r = karis(r, renk("#93b9a3"), yumusak(0.1, 0.42, ince) * 0.45)
    r = karis(r, renk("#0a1613"), yumusak(0.1, 0.42, -ince) * 0.5)
    for s, o, g, k in ((41, 1.1, 5.0, 0.9), (47, 2.6, 2.0, 0.7), (49, 4.4, 1.3, 0.5)):
        r = karis(r, renk("#e3ede4"), damar(x, y, s, o, 2.1, g, 0.5, 2.0, 0.25) * k)
    return r


def traverten(x, y):
    w = donuk(x * 0.7, y * 0.9, 33, 5)
    yy = y + 0.10 * w
    bant = 0.6 * donuk(x * 0.5, yy * 4.5, 34, 7, 0.62) + 0.4 * fbm(x * 0.3, yy * 9, 35, 5, 0.6)
    leke = donuk(x * 3 + w, y * 4.5, 36, 7, 0.7)
    r = np.ones((H, W, 3), np.float32) * renk("#d6c8b1")
    r = karis(r, renk("#ece3d3"), yumusak(-0.02, 0.3, bant))
    r = karis(r, renk("#b7a184"), yumusak(0.02, 0.32, -bant) * 0.9)
    r = karis(r, renk("#f3ece0"), yumusak(0.05, 0.4, leke) * 0.55)
    r = karis(r, renk("#a48c6d"), yumusak(0.1, 0.42, -leke) * 0.4)
    # Dolgulu gözenek: dolgu rengi, düzensiz ve bazı bantlarda.
    p = donuk(x * 16, yy * 42, 51, 4, 0.7)
    r = karis(r, renk("#8f7858"), yumusak(0.27, 0.42, p) * yumusak(-0.05, 0.2, fbm(x * 0.8, yy * 5, 57, 4)) * 0.75)
    return r


def oniks(x, y):
    t = fbm(x * 0.55, y * 0.55, 61, 5, 0.42)
    f = y * 1.25 + x * 0.35 + 0.8 * t + 0.03 * fbm(x * 6, y * 6, 65, 4)
    kalin = fbm(f * 2.6, x * 0.25 + y * 0.1, 62, 4, 0.55)
    ince = fbm(f * 14, x * 0.4, 64, 4, 0.6)
    r = np.ones((H, W, 3), np.float32) * renk("#d3a05c")
    r = karis(r, renk("#f1dcb4"), yumusak(-0.1, 0.45, kalin))
    r = karis(r, renk("#96572a"), yumusak(0.08, 0.6, -kalin) * 0.85)
    r = karis(r, renk("#fbf0da"), yumusak(0.05, 0.55, ince) * 0.45)
    r = karis(r, renk("#7c4420"), yumusak(0.15, 0.6, -ince) * 0.4)
    r = karis(r, renk("#fffaf0"), yumusak(0.1, 0.6, fbm(x * 2.2, y * 2.2, 66, 6, 0.6)) * 0.4)
    r = karis(r, renk("#fbf3e4"), damar(x, y, 69, 1.2, 1.3, 2.0, 1.1) * 0.7)
    return r


def granit(x, y):
    bx, by = x + 0.012 * perlin(x * 33, y * 33, 2), y + 0.012 * perlin(x * 33, y * 33, 5)
    akis = fbm(x * 0.9 + 0.9 * fbm(x, y, 1), y * 2.6, 85, 6, 0.55)
    r = np.ones((H, W, 3), np.float32) * renk("#a4a9ad")
    r = karis(r, renk("#d9dbdb"), yumusak(0.0, 0.5, fbm(bx * 27, by * 27, 73, 4, 0.65) + 0.35 * akis))
    r = karis(r, renk("#6b747c"), yumusak(0.02, 0.42, fbm(bx * 36 + 9, by * 36, 79, 4, 0.7) - 0.45 * akis) * 0.85)
    r = karis(r, renk("#2a2f35"), yumusak(0.2, 0.42, fbm(bx * 52, by * 52 + 4, 87, 3, 0.7) - 0.25 * akis) * 0.92)
    r = karis(r, renk("#b9a596"), yumusak(0.25, 0.5, fbm(bx * 30, by * 30 + 40, 91, 3, 0.6)) * 0.5)
    return r


ad_dizisi = {f.__name__: f for f in (beyaz, altin, kahve, siyah, yesil, traverten, oniks, granit)}
arg = sys.argv[sys.argv.index("--") + 1 :]
for ad in arg[1:]:
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) * (3.0 / W)
    r = ad_dizisi[ad](xx, yy)
    # Taşın kristal dokusu: yakınlaştırınca düz boya gibi durmasın.
    tane = np.random.default_rng(7).normal(0, 1, (H, W)).astype(np.float32)
    r = r * (1 + 0.012 * tane[..., None] + 0.02 * perlin(xx * 90, yy * 90, 3)[..., None])
    (np.clip(r, 0, 1) * 255 + 0.5).astype(np.uint8).tofile(f"{arg[0]}/{ad}.rgb")
    print("TAMAM", ad)
