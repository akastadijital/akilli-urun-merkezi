# Showroom'un mekân görselleri: banyo, otel lobisi, mutfak adası. Bütün sahne burada kurulur, hazır model/fotoğraf yok.
# Çalıştırma: blender --background --factory-startup --python scripts/tas/mekan.py -- <çıktı klasörü> <banyo|lobi|mutfak> [örnek sayısı]
#
# Her mekândan üç görsel çıkar:
#   <ad>-sahne    taş yüzeyleri saydam (delik) sahne
#   <ad>-isik      taş yüzeylere düşen ışık (beyaz mat taşla)
#   <ad>-parlak  cilalı yüzeyin yansıması (siyah parlak taşla)
# Üçü de doğrusal ışık değerinin karekökü / TAVAN olarak yazılır; tarayıcı (cizim.ts) dokuyla çarpıp aynı ton eğrisinden geçirir.
# Taş yüzeylerin köşeleri de <ad>.json olarak yazılır (görsele göre 0..1; sol üst, sağ üst, sağ alt, sol alt).
import json
import sys

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

GEN, YUK = 960, 1200
TAVAN = 4.0  # cizim.ts ile aynı
POZ = {"banyo": 0.5, "lobi": 1.0, "mutfak": 1.35}  # pozlama: açık renk taşın damarı parlamada kaybolmasın

arg = sys.argv[sys.argv.index("--") + 1 :]
CIKTI, AD = arg[0], arg[1]
ORNEK = int(arg[2]) if len(arg) > 2 else 256

bpy.ops.wm.read_factory_settings(use_empty=True)
sahne = bpy.context.scene
TAS = []  # (nesne, en cm, boy cm, köşeler)


def malzeme(ad, renk, puruz=0.5, metal=0.0, isima=0.0):
    m = bpy.data.materials.new(ad)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*renk, 1)
    b.inputs["Roughness"].default_value = puruz
    b.inputs["Metallic"].default_value = metal
    if isima:
        b.inputs["Emission Color"].default_value = (*renk, 1)
        b.inputs["Emission Strength"].default_value = isima
    return m


def ahsap(ad, a, b, olcek=(1, 14, 14)):
    m = malzeme(ad, a, 0.45)
    t = m.node_tree
    p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    k = t.nodes.new("ShaderNodeTexCoord")
    e = t.nodes.new("ShaderNodeMapping")
    e.inputs["Scale"].default_value = olcek
    g = t.nodes.new("ShaderNodeTexNoise")
    g.inputs["Scale"].default_value = 3
    g.inputs["Detail"].default_value = 8
    g.inputs["Distortion"].default_value = 0.8
    r = t.nodes.new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.35, 0.68
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*a, 1), (*b, 1)
    t.links.new(k.outputs["Object"], e.inputs["Vector"])
    t.links.new(e.outputs["Vector"], g.inputs["Vector"])
    t.links.new(g.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], p.inputs["Base Color"])
    return m


def kutu(x0, x1, y0, y1, z0, z1, m, pah=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(m)
    if pah:
        p = o.modifiers.new("pah", "BEVEL")
        p.width, p.segments = pah, 3
    return o


def silindir(x, y, z0, z1, r, m, r2=None, kose=64, yon=None):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0, vertices=kose, location=(x, y, (z0 + z1) / 2))
    o = bpy.context.object
    if yon:
        o.rotation_euler = yon
    bpy.ops.object.shade_smooth_by_angle(angle=0.7)
    o.data.materials.append(m)
    return o


def kure(x, y, z, r, m, olcek=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=64, ring_count=32)
    o = bpy.context.object
    o.scale = olcek
    bpy.ops.object.shade_smooth()
    o.data.materials.append(m)
    return o


def boru(noktalar, r, m):
    e = bpy.data.curves.new("boru", "CURVE")
    e.dimensions, e.bevel_depth, e.bevel_resolution = "3D", r, 8
    s = e.splines.new("BEZIER")
    s.bezier_points.add(len(noktalar) - 1)
    for p, n in zip(s.bezier_points, noktalar):
        p.co = n
        p.handle_left_type = p.handle_right_type = "AUTO"
    o = bpy.data.objects.new("boru", e)
    sahne.collection.objects.link(o)
    e.materials.append(m)
    return o


def isik(konum, hedef, en, boy, guc, renk=(1, 1, 1), yansir=False):
    v = bpy.data.lights.new("isik", "AREA")
    v.shape, v.size, v.size_y, v.energy, v.color = "RECTANGLE", en, boy, guc, renk
    o = bpy.data.objects.new("isik", v)
    o.location = konum
    o.rotation_euler = (Vector(hedef) - Vector(konum)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    o.visible_glossy = yansir  # dolgu ışığı cilalı taşta dikdörtgen leke bırakmasın
    sahne.collection.objects.link(o)
    return o


def tas(sol_ust, sag_ust, sag_alt, sol_alt):
    """Taş kaplanacak düz yüzey; köşeler metre, sıra dokunun köşe sırasıdır."""
    k = [Vector(p) for p in (sol_ust, sag_ust, sag_alt, sol_alt)]
    ag = bpy.data.meshes.new("tas")
    ag.from_pydata([sol_alt, sag_alt, sag_ust, sol_ust], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("tas", ag)
    sahne.collection.objects.link(o)
    TAS.append((o, round((k[1] - k[0]).length * 100), round((k[3] - k[0]).length * 100), k))


def kamera(konum, hedef, odak):
    c = bpy.data.cameras.new("kamera")
    c.lens, c.sensor_fit, c.sensor_width, c.sensor_height = odak, "VERTICAL", 24, 36
    o = bpy.data.objects.new("kamera", c)
    o.location = konum
    o.rotation_euler = (Vector(hedef) - Vector(konum)).to_track_quat("-Z", "Y").to_euler()
    sahne.collection.objects.link(o)
    sahne.camera = o


def ortam(renk, guc):
    w = bpy.data.worlds.new("dunya")
    sahne.world = w
    w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    b.inputs[0].default_value, b.inputs[1].default_value = (*renk, 1), guc


SIVA = malzeme("siva", (0.72, 0.70, 0.67), 0.9)
KOYU = malzeme("koyu", (0.03, 0.032, 0.035), 0.45)
PIRINC = malzeme("pirinc", (0.72, 0.50, 0.24), 0.22, 1)
KROM = malzeme("krom", (0.75, 0.76, 0.78), 0.12, 1)
SERAMIK = malzeme("seramik", (0.86, 0.86, 0.84), 0.12)
CEVIZ = ahsap("ceviz", (0.10, 0.045, 0.02), (0.26, 0.13, 0.06))
MESE = ahsap("mese", (0.36, 0.23, 0.12), (0.55, 0.38, 0.22))
YAPRAK = malzeme("yaprak", (0.05, 0.13, 0.04), 0.5)
KUMAS = malzeme("kumas", (0.42, 0.39, 0.34), 0.95)


def dal(x, y, z, tohum, boy=0.5, adet=22):
    """Vazoda ince dallar ve yaprak: sahneye ölçek verir."""
    r = np.random.default_rng(tohum)
    for _ in range(5):
        dx, dy = r.uniform(-0.32, 0.32, 2) * boy * 1.4
        h = boy * r.uniform(0.75, 1.15)
        boru([(x, y, z), (x + dx * 0.3, y + dy * 0.3, z + h * 0.55), (x + dx, y + dy, z + h)], 0.0025, YAPRAK)
        for i in range(adet // 5):
            t = 0.45 + 0.55 * i / (adet // 5 - 1)
            o = kure(x + dx * t * t, y + dy * t * t, z + h * t, 0.035 * boy * 2, YAPRAK, (1, 0.45, 0.08))
            o.rotation_euler = r.uniform(0, 3, 3)


if AD == "banyo":
    # Arka duvar taş (400 x 300), önünde küvet; yan duvar pencereden ışık alır.
    tas((-2, 0, 3), (2, 0, 3), (2, 0, 0), (-2, 0, 0))
    kutu(-2.05, 2.05, -5, 0.02, -0.05, 0, malzeme("zemin", (0.40, 0.385, 0.36), 0.35), 0)
    kutu(2, 2.05, -6, 0, 0, 3, SIVA, 0)
    kutu(-2.05, 2.05, -6, 0.02, 3, 3.05, SIVA, 0)
    kutu(-2.05, -2, -5, 0, 0, 0.25, SIVA, 0)
    kutu(-2.05, -2, -0.45, 0, 0, 3, SIVA, 0)
    kutu(-2.05, -2, -5, 0, 2.6, 3, SIVA, 0)
    kutu(-2.6, -2.55, -5.2, 0.3, 0, 3, malzeme("gok", (0.86, 0.93, 1.0), 1, 0, 2.6), 0)
    # Küvet: dış kabuk + iç oyuk
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=96, ring_count=48, location=(0.12, -0.85, 0.58))
    k = bpy.context.object
    k.scale = (0.82, 0.40, 0.56)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in k.data.vertices:
        if v.co.z > 0:
            v.co.z = 0
        else:
            # Yuvarlak dip yerine dolgun gövde
            v.co.z = -0.56 * (min(1, -v.co.z / 0.56)) ** 0.55 if v.co.z < -1e-5 else 0
    bpy.ops.object.shade_smooth()
    # Üst kapak yüzünü at, kalınlık ver
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(k.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs(v.co.z) < 1e-4 for v in f.verts)], context="FACES")
    bm.to_mesh(k.data)
    bm.free()
    kal = k.modifiers.new("k", "SOLIDIFY")
    kal.thickness, kal.offset = 0.035, 1
    p = k.modifiers.new("p", "BEVEL")
    p.width, p.segments = 0.012, 4
    k.data.materials.append(SERAMIK)
    # Yer bataryası
    boru([(-0.88, -0.66, 0), (-0.88, -0.66, 0.95), (-0.79, -0.69, 1.03), (-0.60, -0.76, 0.94)], 0.014, PIRINC)
    silindir(-0.88, -0.66, 0, 0.012, 0.05, PIRINC)
    boru([(-0.96, -0.66, 0.78), (-0.88, -0.66, 0.78), (-0.80, -0.66, 0.78)], 0.009, PIRINC)
    # Tabure, havlu, vazo
    silindir(1.20, -0.75, 0.40, 0.44, 0.19, CEVIZ)
    for a in (0.6, 2.7, 4.8):
        silindir(1.20 + 0.13 * np.cos(a), -0.75 + 0.13 * np.sin(a), 0, 0.40, 0.014, CEVIZ)
    kutu(1.08, 1.32, -0.86, -0.66, 0.44, 0.49, malzeme("havlu", (0.75, 0.73, 0.68), 1), 0.02)
    kutu(1.09, 1.31, -0.85, -0.67, 0.49, 0.535, malzeme("havlu2", (0.45, 0.42, 0.37), 1), 0.02)
    silindir(-1.42, -0.28, 0, 0.42, 0.13, malzeme("vazo", (0.10, 0.095, 0.09), 0.6), 0.09)
    dal(-1.42, -0.28, 0.40, 4, 0.95, 40)
    isik((-2.45, -2.0, 1.6), (0.4, -0.6, 0.9), 2.4, 2.0, 150, (1, 0.97, 0.92))
    isik((0.4, -4.6, 2.6), (0, 0, 1.2), 2.5, 1.2, 60, (1, 0.98, 0.95))
    ortam((0.80, 0.88, 1.0), 0.35)
    kamera((0.16, -5.6, 1.40), (0.0, 0, 1.36), 44)

elif AD == "lobi":
    # Büyük arka duvar (700 x 420) ve resepsiyon bankosunun önü (360 x 105).
    tas((-3.5, 0, 4.2), (3.5, 0, 4.2), (3.5, 0, 0), (-3.5, 0, 0))
    tas((-1.8, -1.60, 1.05), (1.8, -1.60, 1.05), (1.8, -1.60, 0.0), (-1.8, -1.60, 0.0))
    kutu(-3.6, 3.6, -9, 0.02, -0.05, 0, malzeme("zemin", (0.16, 0.15, 0.14), 0.16), 0)
    kutu(-3.6, 3.6, -9, 0.02, 4.2, 4.3, SIVA, 0)
    # Yan duvarlar: ahşap lamel
    for i in range(46):
        y = -0.06 - i * 0.12
        kutu(-3.5, -3.42, y - 0.08, y, 0, 4.2, CEVIZ, 0.003)
        kutu(3.42, 3.5, y - 0.08, y, 0, 4.2, CEVIZ, 0.003)
    kutu(-3.56, -3.5, -9, 0, 0, 4.2, KOYU, 0)
    kutu(3.5, 3.56, -9, 0, 0, 4.2, KOYU, 0)
    # Banko gövdesi, üst tabla, süpürgelik ışığı
    kutu(-1.79, 1.79, -1.59, -0.95, 0.0, 1.04, KOYU, 0)
    kutu(-1.86, 1.86, -1.66, -0.90, 1.05, 1.10, PIRINC, 0.004)
    # Sarkıt aydınlatma
    r = np.random.default_rng(2)
    AMPUL = malzeme("ampul", (1.0, 0.78, 0.50), 0.3, 0, 9)
    for x, z in ((-1.15, 2.55), (-0.38, 2.95), (0.38, 2.65), (1.15, 3.05)):
        silindir(x, -1.3, z + 0.34, 4.2, 0.004, KOYU)
        silindir(x, -1.3, z + 0.04, z + 0.34, 0.075, PIRINC, 0.03)
        kure(x, -1.3, z, 0.085, AMPUL)
    # Banko üstü: vazo, zil, ekran
    silindir(1.35, -1.28, 1.10, 1.36, 0.075, SERAMIK, 0.05)
    dal(1.35, -1.28, 1.34, 9, 0.62, 35)
    kutu(-1.25, -0.80, -1.22, -1.20, 1.22, 1.50, KOYU, 0.004)
    kutu(-1.05, -1.00, -1.21, -1.18, 1.10, 1.24, KOYU, 0.002)
    # Ön planda koltuk ve sehpa
    kutu(1.40, 2.40, -4.05, -3.15, 0.14, 0.42, KUMAS, 0.05)
    kutu(2.20, 2.43, -4.05, -3.15, 0.30, 0.80, KUMAS, 0.06)
    kutu(1.40, 2.40, -4.10, -3.95, 0.30, 0.62, KUMAS, 0.05)
    kutu(1.40, 2.40, -3.25, -3.10, 0.30, 0.62, KUMAS, 0.05)
    for x in (1.50, 2.30):
        for y in (-3.95, -3.25):
            silindir(x, y, 0, 0.15, 0.014, PIRINC)
    silindir(-1.75, -3.4, 0.40, 0.43, 0.38, PIRINC)
    silindir(-1.75, -3.4, 0.0, 0.40, 0.03, KOYU)
    silindir(-1.75, -3.4, 0.0, 0.015, 0.22, KOYU)
    silindir(-1.80, -3.4, 0.43, 0.62, 0.05, malzeme("vazo2", (0.12, 0.11, 0.10), 0.5), 0.035)
    dal(-1.80, -3.4, 0.60, 12, 0.5, 30)
    # Duvarı yukarıdan yıkayan ışık + genel
    isik((0, -0.75, 4.12), (0, 0.05, 1.4), 6.6, 0.12, 330, (1, 0.90, 0.76))
    isik((0, -4.2, 4.1), (0, -1.6, 0.3), 3.5, 1.5, 260, (1, 0.94, 0.86))
    isik((-1.5, -8.6, 2.2), (0, -1.0, 1.4), 4, 2.6, 150, (0.86, 0.93, 1))
    ortam((0.8, 0.88, 1), 0.10)
    kamera((-0.55, -8.3, 1.62), (0.0, -0.4, 1.86), 37)

else:
    # Mutfak adası: üst tabla (280 x 110), şelale yan (sol) ve ön yüz.
    X0, X1, Y0, Y1, Z = -1.4, 1.4, -0.55, 0.55, 0.92
    tas((X0, Y1, Z), (X1, Y1, Z), (X1, Y0, Z), (X0, Y0, Z))
    tas((X0, Y0, Z), (X1, Y0, Z), (X1, Y0, 0), (X0, Y0, 0))
    tas((X0, Y1, Z), (X0, Y0, Z), (X0, Y0, 0), (X0, Y1, 0))
    kutu(X0 + 0.002, X1 - 0.002, Y0 + 0.002, Y1 - 0.002, 0, Z - 0.002, KOYU, 0)
    # Zemin: ahşap parke
    parke = [ahsap(f"parke{i}", (0.30 + i * 0.03, 0.19 + i * 0.02, 0.10 + i * 0.012), (0.47 + i * 0.03, 0.32 + i * 0.02, 0.19 + i * 0.015), (2, 22, 22)) for i in range(3)]
    r = np.random.default_rng(5)
    for i in range(44):
        y = -4.4 + i * 0.16
        x = -4 - r.uniform(0, 1.6)
        while x < 4:
            u = r.uniform(1.3, 2.1)
            kutu(x, x + u - 0.002, y, y + 0.158, -0.02, 0, parke[r.integers(3)], 0.0012)
            x += u
    # Arka: dolap duvarı, tezgâh nişi, raf
    kutu(-4, 4, 2.6, 2.7, 0, 2.9, SIVA, 0)
    kutu(-4, 4, -5, 2.7, 2.9, 2.95, SIVA, 0)
    kutu(4, 4.05, -5, 2.7, 0, 2.9, SIVA, 0)
    DOLAP = malzeme("dolap", (0.17, 0.19, 0.175), 0.5)
    for i in range(6):
        kutu(-2.7 + i * 0.75, -1.955 + i * 0.75, 1.98, 2.6, 0.10, 0.88, DOLAP, 0.004)
        boru([(-2.55 + i * 0.75, 1.955, 0.82), (-2.1 + i * 0.75, 1.955, 0.82)], 0.006, PIRINC)
    kutu(-2.72, 1.82, 1.95, 2.6, 0.89, 0.925, malzeme("arka tezgah", (0.62, 0.60, 0.56), 0.3), 0.003)
    for i in range(2):
        kutu(1.85 + i * 0.75, 2.595 + i * 0.75, 1.96, 2.6, 0.10, 2.45, DOLAP, 0.004)
        boru([(1.98 + i * 0.75, 1.93, 1.0), (1.98 + i * 0.75, 1.93, 1.5)], 0.006, PIRINC)
    kutu(-2.6, 1.6, 2.35, 2.6, 1.62, 1.66, MESE, 0.003)
    for x, h, rr in ((-2.2, 0.24, 0.06), (-1.95, 0.16, 0.075), (-1.1, 0.20, 0.05), (-0.95, 0.26, 0.045), (0.2, 0.13, 0.085), (0.95, 0.22, 0.055), (1.2, 0.15, 0.06)):
        silindir(x, 2.47, 1.66, 1.66 + h, rr, SERAMIK if h < 0.22 else KUMAS, rr * 0.75)
    boru([(-0.4, 2.35, 0.92), (-0.4, 2.35, 1.22), (-0.4, 2.25, 1.30), (-0.4, 2.14, 1.20)], 0.012, PIRINC)
    # Ada üstü: kesme tahtası, kâse, meyve, vazo
    silindir(0.62, 0.12, Z + 0.055, Z + 0.13, 0.09, SERAMIK, 0.17)
    silindir(0.62, 0.12, Z, Z + 0.055, 0.06, SERAMIK, 0.09)
    LIMON = malzeme("limon", (0.80, 0.52, 0.05), 0.45)
    for dx, dy, dz in ((0.05, 0.02, 0.15), (-0.06, 0.04, 0.15), (0, -0.06, 0.15), (0.01, 0.01, 0.20)):
        kure(0.62 + dx, 0.12 + dy, Z + dz, 0.037, LIMON, (1.2, 1, 1))
    silindir(1.08, 0.28, Z, Z + 0.26, 0.06, malzeme("cam vazo", (0.07, 0.075, 0.07), 0.15), 0.045)
    dal(1.08, 0.28, Z + 0.24, 21, 0.6, 35)
    # Tabureler (arka tarafta) ve sarkıtlar
    for x in (-0.75, 0.05, 0.85):
        silindir(x, 0.98, 0.64, 0.69, 0.18, CEVIZ)
        for a in (0.8, 2.36, 3.93, 5.5):
            boru([(x + 0.12 * np.cos(a), 0.98 + 0.12 * np.sin(a), 0.64), (x + 0.19 * np.cos(a), 0.98 + 0.19 * np.sin(a), 0)], 0.010, KOYU)
    for x in (-0.7, 0.7):
        silindir(x, 0, 2.12, 2.9, 0.004, KOYU)
        silindir(x, 0, 1.90, 2.12, 0.19, PIRINC, 0.03)
        kure(x, 0, 1.93, 0.05, malzeme("ampul", (1, 0.80, 0.55), 0.3, 0, 10))
    isik((-4.6, -0.6, 1.9), (0, 0.2, 0.7), 3.2, 2.2, 120, (1, 0.97, 0.92))
    isik((0.5, -4.6, 2.6), (0, 0.5, 0.8), 3.5, 1.4, 105, (1, 0.96, 0.9))
    isik((0, 1.2, 2.85), (0, 2.4, 1.0), 4.5, 0.3, 26, (1, 0.90, 0.78))
    ortam((0.80, 0.88, 1.0), 0.30)
    kamera((-1.9, -4.3, 2.0), (0.06, 0.22, 1.02), 38)

# ---- Çizim ----
sahne.render.engine = "CYCLES"
c = sahne.cycles
c.samples, c.use_denoising, c.use_adaptive_sampling = ORNEK, True, True
c.sample_clamp_indirect = 6
c.max_bounces = 8
tercih = bpy.context.preferences.addons["cycles"].preferences
for tur in ("OPTIX", "CUDA"):
    try:
        tercih.compute_device_type = tur
        tercih.get_devices()
        for d in tercih.devices:
            d.use = d.type == tur
        c.device = "GPU"
        break
    except TypeError:
        continue
sahne.render.resolution_x, sahne.render.resolution_y, sahne.render.resolution_percentage = GEN, YUK, 100
sahne.render.film_transparent = True
sahne.render.image_settings.file_format = "OPEN_EXR"
sahne.render.image_settings.color_depth = "32"
sahne.render.image_settings.color_mode = "RGBA"


def tas_malzemesi(tur):
    m = bpy.data.materials.new(tur)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    c_ = t.nodes.new("ShaderNodeOutputMaterial")
    if tur == "parlak":
        y = t.nodes.new("ShaderNodeBsdfPrincipled")
        y.inputs["Base Color"].default_value = (0, 0, 0, 1)
        y.inputs["Roughness"].default_value = 0.09
    else:
        y = t.nodes.new("ShaderNodeBsdfDiffuse")
        y.inputs["Color"].default_value = (1, 1, 1, 1) if tur == "isik" else (0.5, 0.5, 0.5, 1)
    son = y
    if tur == "sahne":
        # Kameraya delik, sahnenin geri kalanına orta tonlu taş (yansıma ve renk sekmesi doğal kalsın).
        d, k_, yol = t.nodes.new("ShaderNodeHoldout"), t.nodes.new("ShaderNodeMixShader"), t.nodes.new("ShaderNodeLightPath")
        t.links.new(yol.outputs["Is Camera Ray"], k_.inputs[0])
        t.links.new(y.outputs[0], k_.inputs[1])
        t.links.new(d.outputs[0], k_.inputs[2])
        son = k_
    t.links.new(son.outputs[0], c_.inputs[0])
    return m


for tur in ("sahne", "isik", "parlak"):
    m = tas_malzemesi(tur)
    for o, *_ in TAS:
        o.data.materials.clear()
        o.data.materials.append(m)
    yol = f"{CIKTI}/{AD}-{tur}.exr"
    sahne.render.filepath = yol
    bpy.ops.render.render(write_still=True)
    g = bpy.data.images.load(yol)
    p = np.empty(GEN * YUK * 4, np.float32)
    g.pixels.foreach_get(p)
    p = p.reshape(YUK, GEN, 4)
    a = np.clip(p[..., 3:], 0, 1)
    renk = p[..., :3] / np.maximum(a, 1e-4) if tur == "sahne" else p[..., :3]
    # Doğrusal değer → karekök kodlama (koyu tonlarda yeterli ayrıntı).
    kod = np.sqrt(np.clip(renk * POZ[AD] / TAVAN, 0, 1))
    son = np.concatenate([kod, a if tur == "sahne" else np.ones_like(a)], 2)
    np.flipud((son * 255 + 0.5).astype(np.uint8)).tofile(f"{CIKTI}/{AD}-{tur}.rgba")

yuzeyler = []
for o, en, boy, k in TAS:
    n = [world_to_camera_view(sahne, sahne.camera, p) for p in k]
    yuzeyler.append({"enCm": en, "boyCm": boy, "kose": [[round(v.x, 5), round(1 - v.y, 5)] for v in n]})
with open(f"{CIKTI}/{AD}.json", "w") as f:
    json.dump(yuzeyler, f)
print("TAMAM", AD, json.dumps(yuzeyler))
