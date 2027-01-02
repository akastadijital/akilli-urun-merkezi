# Showroom'un mekân görselleri: banyo, otel lobisi, mutfak adası. Odalar burada kurulur; yüzey dokusu, eşya ve ortam
# ışığı Poly Haven'dan (CC0) gelir, listesi scripts/tas/varlik.json. Ham dosyalar depoda durmaz: önce varlik-indir.mjs.
# Çalıştırma: blender --background --factory-startup --python scripts/tas/mekan.py -- <varlık klasörü> <çıktı klasörü>
#   <banyo|lobi|mutfak> [örnek sayısı] [boyut %]
#
# Her mekândan dört görsel çıkar:
#   <ad>-isik      taş yüzeylere düşen ışık (beyaz mat taşla)
#   <ad>-parlak    cilalı yüzeyin yansıması (siyah, net yansıtan taşla)
#   <ad>-honlu     honlu yüzeyin yansıması (siyah, bulanık yansıtan taşla)
#   <ad>-sahne     taş yüzeyleri saydam (delik) sahne
# Dördü de doğrusal ışık değerinin karekökü / TAVAN olarak yazılır; tarayıcı (cizim.ts) dokuyla çarpıp aynı ton eğrisinden geçirir.
# Taş yüzeylerin köşeleri de <ad>.json olarak yazılır (görsele göre 0..1; sol üst, sağ üst, sağ alt, sol alt).
import json
import math
import sys

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

TAVAN = 4.0  # cizim.ts ile aynı

arg = sys.argv[sys.argv.index("--") + 1 :]
VARLIK, CIKTI, AD = arg[0], arg[1], arg[2]
ORNEK = int(arg[3]) if len(arg) > 3 else 384  # 0: yalnız yeniden kodla
ORAN = int(arg[4]) / 100 if len(arg) > 4 else 1
GEN, YUK = round(1440 * ORAN), round(1800 * ORAN)

bpy.ops.wm.read_factory_settings(use_empty=True)
sahne = bpy.context.scene
TAS = []  # taş malzemesi alacak nesneler
YUZEY = []  # kaplanacak düz yüzeyler
rast = np.random.default_rng(7)


# ---- Malzeme ----
def ana(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def malzeme(ad, renk, puruz=0.5, metal=0.0, isima=0.0):
    m = bpy.data.materials.new(ad)
    m.use_nodes = True
    b = ana(m)
    b.inputs["Base Color"].default_value = (*renk, 1)
    b.inputs["Roughness"].default_value = puruz
    b.inputs["Metallic"].default_value = metal
    if isima:
        b.inputs["Emission Color"].default_value = (*renk, 1)
        b.inputs["Emission Strength"].default_value = isima
    return m


def dokulu(ad, boy, carpan=(1, 1, 1), puruz=(0, 1), yon=0, kabart=1.0, solgun=1.0, duz=None):
    """Taranmış yüzey. boy: karonun gerçek kenarı (m); puruz: pürüz haritasının eşlendiği aralık; yon: derece; duz: dokunun çoğunun yerini
    alan düz renk (boyalı sıva: lekesi az, kabartısı tam)."""
    m = bpy.data.materials.new(ad)
    m.use_nodes = True
    t, b = m.node_tree, ana(m)
    uv, e = t.nodes.new("ShaderNodeUVMap"), t.nodes.new("ShaderNodeMapping")
    e.inputs["Scale"].default_value = (1 / boy, 1 / boy, 1)
    e.inputs["Rotation"].default_value = (0, 0, math.radians(yon))
    t.links.new(uv.outputs[0], e.inputs[0])

    def resim(tur, renk):
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(f"{VARLIK}/{ad}/{ad}_{tur}_2k.jpg")
        if not renk:
            n.image.colorspace_settings.name = "Non-Color"
        t.links.new(e.outputs[0], n.inputs[0])
        return n.outputs[0]

    k = t.nodes.new("ShaderNodeVectorMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = carpan
    h = t.nodes.new("ShaderNodeHueSaturation")
    h.inputs["Saturation"].default_value = solgun
    t.links.new(resim("diff", True), h.inputs["Color"])
    if duz:
        x = t.nodes.new("ShaderNodeMixRGB")
        x.inputs[0].default_value = 0.88
        x.inputs[2].default_value = (*duz, 1)
        t.links.new(h.outputs[0], x.inputs[1])
        t.links.new(x.outputs[0], k.inputs[0])
    else:
        t.links.new(h.outputs[0], k.inputs[0])
    t.links.new(k.outputs[0], b.inputs["Base Color"])
    r = t.nodes.new("ShaderNodeMapRange")
    r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = puruz
    t.links.new(resim("rough", False), r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Roughness"])
    n = t.nodes.new("ShaderNodeNormalMap")
    n.inputs["Strength"].default_value = kabart
    t.links.new(resim("nor_gl", False), n.inputs["Color"])
    t.links.new(n.outputs[0], b.inputs["Normal"])
    return m


def firca(m, guc=0.12):
    """Metalde ince pürüz dalgası: ayna gibi kusursuz durmasın."""
    t, b = m.node_tree, ana(m)
    g, r = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeMapRange")
    g.inputs["Scale"].default_value, g.inputs["Detail"].default_value = 18, 6
    p = b.inputs["Roughness"].default_value
    r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = p - guc / 2, p + guc
    t.links.new(g.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Roughness"])
    return m


# ---- Nesne ----
def uv_ver(o):
    """Doku metre ölçüsünde, yüzün baktığı yöne göre serilir; her nesne dokunun başka yerinden başlar."""
    ag = o.data
    uv = ag.uv_layers.active or ag.uv_layers.new()
    kx, ky = rast.uniform(0, 3, 2)
    for p in ag.polygons:
        n = p.normal
        eks = max(range(3), key=lambda i: abs(n[i]))
        for i in p.loop_indices:
            v = o.matrix_world @ ag.vertices[ag.loops[i].vertex_index].co
            uv.data[i].uv = ((v.y, v.z) if eks == 0 else (v.x, v.z) if eks == 1 else (v.x, v.y))
            uv.data[i].uv += Vector((kx, ky))


def pahla(o, pah, adim=3):
    if pah:
        p = o.modifiers.new("pah", "BEVEL")
        p.width, p.segments, p.harden_normals = pah, adim, False
        for f in o.data.polygons:
            f.use_smooth = True
        o.modifiers.new("normal", "WEIGHTED_NORMAL").keep_sharp = True


def kutu(x0, x1, y0, y1, z0, z1, m, pah=0.003):
    ag = bpy.data.meshes.new("kutu")
    k = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    ag.from_pydata(k, [], [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])
    o = bpy.data.objects.new("kutu", ag)
    sahne.collection.objects.link(o)
    uv_ver(o)
    if m:
        ag.materials.append(m)
    pahla(o, pah)
    return o


def donel(x, y, kesit, m, en=1.0, boy=1.0, us=2.0, kose=96, don=0):
    """Kesiti (yarıçap, yükseklik) döndürür; us > 2 köşeleri dolgun elips yapar."""
    ag = bpy.data.meshes.new("donel")
    nk, n = [], len(kesit)
    for r, z in kesit:
        for i in range(kose):
            a = 2 * math.pi * i / kose
            c, s = math.cos(a), math.sin(a)
            nk.append((math.copysign(abs(c) ** (2 / us), c) * r * en, math.copysign(abs(s) ** (2 / us), s) * r * boy, z))
    yz = [(j * kose + i, j * kose + (i + 1) % kose, (j + 1) * kose + (i + 1) % kose, (j + 1) * kose + i) for j in range(n - 1) for i in range(kose)]
    ag.from_pydata(nk, [], yz)
    o = bpy.data.objects.new("donel", ag)
    o.location, o.rotation_euler = (x, y, 0), (0, 0, don)
    sahne.collection.objects.link(o)
    for f in ag.polygons:
        f.use_smooth = True
    uv_ver(o)
    ag.materials.append(m)
    return o


def silindir(x, y, z0, z1, r, m, r2=None, pah=0.003):
    r2 = r if r2 is None else r2
    return donel(x, y, [(0.0001, z0), (r - pah, z0), (r, z0 + pah), (r2, z1 - pah), (r2 - pah, z1), (0.0001, z1)], m)


def kure(x, y, z, r, m):
    return donel(x, y, [(max(1e-4, r * math.sin(a)), z - r * math.cos(a)) for a in np.linspace(0, math.pi, 33)], m)


def boru(noktalar, r, m, kapali=True):
    e = bpy.data.curves.new("boru", "CURVE")
    e.dimensions, e.bevel_depth, e.bevel_resolution, e.use_fill_caps = "3D", r, 8, kapali
    e.resolution_u = 24
    s = e.splines.new("BEZIER")
    s.bezier_points.add(len(noktalar) - 1)
    for p, n in zip(s.bezier_points, noktalar):
        p.co = n
        p.handle_left_type = p.handle_right_type = "AUTO"
    o = bpy.data.objects.new("boru", e)
    sahne.collection.objects.link(o)
    e.materials.append(m)
    return o


def model(ad, x, y, z, don=0, olcek=1.0, sec="", yatik=(0, 0)):
    """Poly Haven eşyası: tabanının ortası verilen noktaya gelir. sec: dosyadaki parçalardan yalnız adı böyle biten."""
    once = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{VARLIK}/{ad}/{ad}.gltf")
    gelen = [o for o in bpy.data.objects if o not in once]
    bpy.context.view_layer.update()
    kalan = [o for o in gelen if o.type == "MESH" and o.name.split(".")[0].endswith(sec)]
    for o in kalan:
        d = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = d
    for o in gelen:
        if o not in kalan:
            bpy.data.objects.remove(o)
    k = np.array([o.matrix_world @ Vector(c) for o in kalan for c in o.bound_box])
    orta = Vector(((k[:, 0].min() + k[:, 0].max()) / 2, (k[:, 1].min() + k[:, 1].max()) / 2, k[:, 2].min()))
    b = bpy.data.objects.new(ad, None)
    sahne.collection.objects.link(b)
    for o in kalan:
        o.location = o.location - orta
        o.parent = b
    b.location, b.scale = (x, y, z), (olcek,) * 3
    b.rotation_euler = (math.radians(yatik[0]), math.radians(yatik[1]), math.radians(don))
    return kalan


def saksi(x, y, r, h, m, bitki, don=0, olcek=1.0):
    donel(x, y, [(0.0001, 0), (r * 0.72, 0), (r * 0.76, 0.01), (r, h - 0.006), (r - 0.006, h), (r - 0.018, h), (r - 0.022, h - 0.01), (r - 0.03, h - 0.05)], m)
    silindir(x, y, h - 0.06, h - 0.045, r - 0.02, TOPRAK)
    model("pachira_aquatica_01", x, y, h - 0.06, don, olcek, bitki)


def havlu(x, y, z, en, boy, adet, don=0):
    """Katlı havlu: her kat hafif kaymış, kenarı yuvarlak."""
    for i in range(adet):
        h = 0.034
        o = kutu(-en / 2, en / 2, -boy / 2, boy / 2, 0, h, KETEN if i % 3 else KETEN2, 0)
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = 0.0155, 6
        alt = o.modifiers.new("s", "SUBSURF")
        alt.levels = alt.render_levels = 3
        d = o.modifiers.new("d", "DISPLACE")
        d.strength, d.mid_level = 0.012, 0.5
        g = bpy.data.textures.new("g", "CLOUDS")
        g.noise_scale = 0.12
        d.texture, d.texture_coords = g, "GLOBAL"
        for f in o.data.polygons:
            f.use_smooth = True
        o.location = (x + rast.uniform(-0.006, 0.006), y + rast.uniform(-0.006, 0.006), z + i * h)
        o.rotation_euler = (0, 0, math.radians(don + rast.uniform(-2.5, 2.5)))


# ---- Taş ----
def tas(sol_ust, sag_ust, sag_alt, sol_alt, kay=None):
    """Kaplanacak düz yüzey. Köşeler metre, sıra dokunun köşe sırasıdır. kay: komşu yüzeyin deseninin devamıysa
    (yüzeyin cm olarak kayması, komşunun en/boyu). Öndeki yüzey önce yazılır: görselde üst üste binerse o geçer."""
    k = [Vector(p) for p in (sol_ust, sag_ust, sag_alt, sol_alt)]
    YUZEY.append((round((k[1] - k[0]).length * 100), round((k[3] - k[0]).length * 100), k, kay))


def tas_kutu(x0, x1, y0, y1, z0, z1, pah=0.003):
    TAS.append(kutu(x0, x1, y0, y1, z0, z1, None, pah))


# ---- Işık ve kamera ----
def isik(konum, hedef, en, boy, guc, renk=(1, 1, 1), yansir=False):
    v = bpy.data.lights.new("isik", "AREA")
    v.shape, v.size, v.size_y, v.energy, v.color = "RECTANGLE", en, boy, guc, renk
    o = bpy.data.objects.new("isik", v)
    o.location = konum
    o.rotation_euler = (Vector(hedef) - Vector(konum)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    o.visible_glossy = yansir  # dolgu ışığı cilalı taşta dikdörtgen leke bırakmasın
    sahne.collection.objects.link(o)


def gunes(yon, guc, yumusak=1.5, renk=(1, 0.90, 0.76)):
    v = bpy.data.lights.new("gunes", "SUN")
    v.energy, v.angle, v.color = guc, math.radians(yumusak), renk
    o = bpy.data.objects.new("gunes", v)
    o.rotation_euler = Vector(yon).to_track_quat("-Z", "Y").to_euler()
    sahne.collection.objects.link(o)


def pencere(x, y0, y1, z0, z1, bolme, guc, sira=1):
    """Sol duvardaki pencere: dışarının aydınlığı, ince koyu doğrama. Cilalı taşta pencere olarak yansır."""
    m = malzeme("disari", (0.88, 0.94, 1.0), 1, 0, guc)
    d = kutu(x - 1.3, x - 1.28, y0 - 1.2, y1 + 1.2, z0 - 1, z1 + 1, m, 0)
    d.visible_shadow = False  # güneşi kesmesin
    for i in range(bolme + 1):
        y = y0 + (y1 - y0) * i / bolme
        kutu(x - 0.09, x - 0.03, y - 0.022, y + 0.022, z0, z1, KOYU)
    for i in range(sira + 1):
        z = z0 + (z1 - z0) * i / sira
        kutu(x - 0.09, x - 0.03, y0, y1, z - 0.022, z + 0.022, KOYU)


def sol_duvar(x, y_arka, y_on, tavan, p, m):
    """Pencere boşluğu bırakılmış sol duvar; p = (y0, y1, z0, z1)."""
    y0, y1, z0, z1 = p
    for a, b, c, d in ((y_on, y0, 0, tavan), (y1, y_arka, 0, tavan), (y0, y1, 0, z0), (y0, y1, z1, tavan)):
        if b > a and d > c:
            kutu(x - 0.16, x, a, b, c, d, m, 0)


def ortam(ad, guc, don):
    w = bpy.data.worlds.new("dunya")
    sahne.world = w
    w.use_nodes = True
    t = w.node_tree
    b = next(n for n in t.nodes if n.type == "BACKGROUND")
    r, e, k = (t.nodes.new(f"ShaderNode{n}") for n in ("TexEnvironment", "Mapping", "TexCoord"))
    r.image = bpy.data.images.load(f"{VARLIK}/{ad}/{ad}_4k.hdr")
    e.inputs["Rotation"].default_value = (0, 0, math.radians(don))
    t.links.new(k.outputs["Generated"], e.inputs[0])
    t.links.new(e.outputs[0], r.inputs[0])
    # Ortamın kendi renkleri (renkli eşya, mavi gölge) taşa bulaşmasın
    h = t.nodes.new("ShaderNodeHueSaturation")
    h.inputs["Saturation"].default_value = 0.35
    t.links.new(r.outputs[0], h.inputs["Color"])
    t.links.new(h.outputs[0], b.inputs[0])
    b.inputs[1].default_value = guc


def kamera(konum, hedef, odak, kaydir=0.0, net=None, diyafram=5.6):
    """Kamera düz bakar, kadraj kaydırılır (mimari çekim): düşey çizgiler paralel kalır."""
    c = bpy.data.cameras.new("kamera")
    c.lens, c.sensor_fit, c.sensor_width, c.sensor_height, c.shift_y = odak, "VERTICAL", 24, 36, kaydir
    if net:
        c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, net, diyafram
    o = bpy.data.objects.new("kamera", c)
    o.location = konum
    o.rotation_euler = Vector((hedef[0] - konum[0], hedef[1] - konum[1], 0)).to_track_quat("-Z", "Y").to_euler()
    sahne.collection.objects.link(o)
    sahne.camera = o


SIVA = dokulu("white_plaster_02", 2.2, (1, 1, 1), (0.8, 1), kabart=0.25, solgun=0.3, duz=(0.80, 0.775, 0.735))
CEVIZ = dokulu("natural_walnut_veneer", 1.4, (0.80, 0.76, 0.72), (0.30, 0.62), kabart=0.5)
MESE = dokulu("oak_veneer_01", 1.4, (0.92, 0.90, 0.88), (0.35, 0.68), kabart=0.5)
KETEN = dokulu("rough_linen", 0.45, (1.9, 1.8, 1.65), (0.85, 1), kabart=0.9, solgun=0)
KETEN2 = dokulu("rough_linen", 0.45, (1.05, 0.92, 0.76), (0.85, 1), kabart=0.9, solgun=0)
KOYU = malzeme("koyu", (0.022, 0.022, 0.023), 0.42)
PIRINC = firca(malzeme("pirinc", (0.70, 0.49, 0.25), 0.26, 1))
SERAMIK = malzeme("seramik", (0.80, 0.79, 0.76), 0.22)
ana(SERAMIK).inputs["Coat Weight"].default_value = 0.5
TOPRAK = malzeme("toprak", (0.035, 0.025, 0.018), 1)
SAKSI = dokulu("smooth_concrete_floor", 1.2, (1.0, 0.95, 0.88), (0.6, 0.9), kabart=0.8, solgun=0.15)


if AD == "banyo":
    # Arka duvar taş (420 x 280); önünde taş kaplı alçak tesisat duvarı, önünde küvet. Gün ışığı soldaki pencereden.
    X0, X1, T, RY, RZ = -2.1, 2.1, 2.8, -0.20, 0.98
    tas((X0, RY, RZ), (X1, RY, RZ), (X1, RY, 0), (X0, RY, 0))
    tas((X0, 0, RZ), (X1, 0, RZ), (X1, RY, RZ), (X0, RY, RZ), ((0, -20), (420, 98)))
    tas((X0, 0, T), (X1, 0, T), (X1, 0, 0), (X0, 0, 0))
    tas_kutu(X0, X1, 0, 0.03, 0, T, 0)
    tas_kutu(X0, X1, RY, 0, 0, RZ, 0.004)
    kutu(X0, X1, -7, 0.02, -0.05, 0, dokulu("smooth_concrete_floor", 2.6, (1, 1, 1), (0.30, 0.60), kabart=0.06, solgun=0.3, duz=(0.40, 0.375, 0.34)), 0)
    kutu(X0 - 0.2, X1 + 0.2, -7, 0.02, T, T + 0.05, SIVA, 0)
    kutu(X1, X1 + 0.1, -7, 0.02, 0, T, SIVA, 0)
    p = (-3.5, -0.75, 0.30, 2.45)
    sol_duvar(X0, 0.02, -7, T, p, SIVA)
    pencere(X0, *p, 3, 5)
    # Küvet: dışı dolgun elips, ince yuvarlak ağız, içi oyuk
    ag = [(0.0001, 0.0), (0.70, 0.0), (0.735, 0.012), (0.79, 0.10), (0.87, 0.28), (0.95, 0.46), (0.985, 0.555), (0.992, 0.572), (0.988, 0.585),
          (0.975, 0.590), (0.960, 0.586), (0.950, 0.570), (0.915, 0.46), (0.84, 0.28), (0.76, 0.16), (0.66, 0.125), (0.0001, 0.12)]
    k = donel(-0.06, -0.98, ag, malzeme("kuvet", (0.82, 0.815, 0.80), 0.30), 0.84, 0.41, 2.35, 128)
    k.modifiers.new("s", "SUBSURF").render_levels = 2
    # Yer bataryası
    bx, by = -0.16, -0.40
    silindir(bx, by, 0, 0.010, 0.045, PIRINC, pah=0.002)
    boru([(bx, by, 0), (bx, by, 0.5), (bx, by, 0.92), (bx + 0.005, by - 0.05, 1.005), (bx + 0.01, by - 0.13, 1.025), (bx + 0.015, by - 0.22, 1.01), (bx + 0.017, by - 0.255, 0.965)], 0.0125, PIRINC)
    silindir(bx, by, 0.70, 0.78, 0.021, PIRINC)
    boru([(bx, by, 0.74), (bx + 0.075, by, 0.74)], 0.007, PIRINC)
    # Tabure ve havlular, duvar üstü, bitki
    model("wooden_stool_01", 0.92, -1.72, 0, 20, 1.0)
    havlu(0.92, -1.72, 0.44, 0.27, 0.20, 4, 12)
    model("ceramic_vase_01", 0.98, -0.10, RZ, 30, 0.62)
    model("ceramic_vase_03", 1.17, -0.11, RZ, 15, 0.55)
    model("brass_vase_01", 0.55, -0.10, RZ, 0, 0.34)
    saksi(-1.17, -0.47, 0.17, 0.34, SAKSI, "_c", 70, 0.85)
    gunes((0.80, 0.42, -0.50), 5, 2.5)
    isik((X0 - 0.3, -2.1, 1.4), (0.3, -0.6, 0.8), 2.6, 2.1, 60, (0.95, 0.975, 1))
    ortam("modern_bathroom", 0.9, 90)
    kamera((0.10, -4.85, 1.18), (0.10, 0), 44, 0.03, 4.3, 4)

elif AD == "lobi":
    # Arka duvar taş (640 x 340), resepsiyon bankosu taş (240 x 106, 4 cm tabla). Sol cephe cam, sağ duvar ceviz lamel.
    X0, X1, T = -3.2, 3.2, 3.4
    BX0, BX1, BY0, BY1, BZ, K = -1.15, 1.25, -1.75, -1.05, 1.06, 0.04
    tas((BX0, BY0, BZ), (BX1, BY0, BZ), (BX1, BY0, BZ - K), (BX0, BY0, BZ - K), ((0, 70), (240, 70)))
    tas((BX0, BY1, BZ), (BX1, BY1, BZ), (BX1, BY0, BZ), (BX0, BY0, BZ))
    tas((BX0 + 0.03, BY0 + 0.035, BZ - K), (BX1 - 0.03, BY0 + 0.035, BZ - K), (BX1 - 0.03, BY0 + 0.035, 0.07), (BX0 + 0.03, BY0 + 0.035, 0.07))
    tas((X0, 0, T), (X1, 0, T), (X1, 0, 0), (X0, 0, 0))
    tas_kutu(X0, X1, 0, 0.03, 0, T, 0)
    tas_kutu(BX0, BX1, BY0, BY1, BZ - K, BZ, 0.004)
    tas_kutu(BX0 + 0.03, BX1 - 0.03, BY0 + 0.035, BY1, 0.07, BZ - K, 0.003)
    kutu(BX0 + 0.08, BX1 - 0.08, BY0 + 0.09, BY1, 0, 0.07, PIRINC, 0)
    kutu(X0, X1, -9, 0.02, -0.05, 0, dokulu("terrazzo_tiles", 2.4, (0.62, 0.585, 0.54), (0.10, 0.34), kabart=0.35, solgun=0.7), 0)
    # Tavan: duvar dibinde gizli ışık oluğu
    kutu(X0 - 0.3, X1 + 0.3, -9, -0.34, T - 0.14, T + 0.05, SIVA, 0.002)
    kutu(X0 - 0.3, X1 + 0.3, -0.34, 0.03, T + 0.10, T + 0.15, SIVA, 0)
    isik((0, -0.25, T + 0.05), (0, -0.02, 0.9), 6.2, 0.05, 32, (1, 0.80, 0.58))
    for i in range(70):
        y = -0.03 - i * 0.075
        kutu(X1 - 0.035, X1, y - 0.045, y, 0, T - 0.14, CEVIZ, 0.002)
    kutu(X1, X1 + 0.05, -9, 0, 0, T, KOYU, 0)
    p = (-7.2, -0.9, 0.08, 3.1)
    sol_duvar(X0, 0.02, -9, T, p, SIVA)
    pencere(X0, *p, 5, 4)
    # Sarkıtlar
    for x in (-0.60, 0.05, 0.70):
        model("modern_ceiling_lamp_01", x, -1.4, T - 0.14 - 0.95 * 0.95, 0, 0.95)
        kure(x, -1.4, T - 0.14 - 0.95 * 0.95 + 0.16, 0.05, malzeme("ampul", (1.0, 0.72, 0.42), 0.3, 0, 14))
    # Banko üstü
    model("ceramic_vase_01", 0.92, -1.32, BZ, 40, 0.75)
    model("pachira_aquatica_01", 0.92, -1.32, BZ + 0.25, 10, 0.62, "_b")
    model("tea_set_01", -0.72, -1.38, BZ, 0, 0.9, "cup_small_01")
    kutu(-0.35, -0.02, -1.52, -1.29, BZ, BZ + 0.018, KOYU, 0.003)
    kutu(-0.33, -0.05, -1.51, -1.31, BZ + 0.018, BZ + 0.034, KETEN2, 0.002)
    # Ön planda koltuk, kilimin üstünde
    kutu(0.05, 2.2, -4.6, -2.75, 0, 0.012, KETEN2, 0.004)
    model("modern_arm_chair_01", 0.74, -3.45, 0.012, -38)
    saksi(-1.62, -1.25, 0.22, 0.40, SAKSI, "_d", 30, 0.95)
    gunes((0.72, 0.62, -0.52), 6, 2.0)
    isik((X0 - 0.4, -4, 1.7), (0.4, -1.2, 1.0), 5, 2.9, 130, (0.95, 0.975, 1))
    ortam("hotel_room", 1.0, 0)
    kamera((-0.50, -7.0, 1.40), (0.02, 0), 47, 0.0, 5.3, 4)

else:
    # Mutfak adası: 4 cm üst tabla ve iki şelale yan, içeride taş ön yüz. Sol duvarda pencere, arkada meşe dolap.
    X0, X1, Y0, Y1, Z, K = -1.35, 1.35, -0.55, 0.55, 0.92, 0.04
    en, boy = 270, 110
    tas((X0, Y0, Z), (X1, Y0, Z), (X1, Y0, Z - K), (X0, Y0, Z - K), ((0, boy), (en, boy)))
    tas((X0, Y0, Z - K), (X0 + K, Y0, Z - K), (X0 + K, Y0, 0), (X0, Y0, 0), ((boy, 4), (boy, 92)))
    tas((X1 - K, Y0, Z - K), (X1, Y0, Z - K), (X1, Y0, 0), (X1 - K, Y0, 0), ((-4, 4), (boy, 92)))
    tas((X1 - K, Y0 + 0.05, Z - K), (X1 - K, Y0, Z - K), (X1 - K, Y0, 0), (X1 - K, Y0 + 0.05, 0), ((-9, 4), (boy, 92)))
    tas((X0, Y1, Z), (X1, Y1, Z), (X1, Y0, Z), (X0, Y0, Z))
    tas((X0, Y1, Z), (X0, Y0, Z), (X0, Y0, 0), (X0, Y1, 0))
    tas((X0 + K, Y0 + 0.05, Z - K), (X1 - K, Y0 + 0.05, Z - K), (X1 - K, Y0 + 0.05, 0), (X0 + K, Y0 + 0.05, 0))
    tas_kutu(X0, X1, Y0, Y1, Z - K, Z, 0.003)
    tas_kutu(X0, X0 + K, Y0, Y1, 0, Z - K, 0.0015)
    tas_kutu(X1 - K, X1, Y0, Y1, 0, Z - K, 0.0015)
    tas_kutu(X0 + K, X1 - K, Y0 + 0.05, Y0 + 0.07, 0, Z - K, 0)
    kutu(X0 + K, X1 - K, Y0 + 0.07, Y1 - 0.25, 0, Z - K, KOYU, 0)
    AY, T, DX0, DX1 = 2.55, 2.75, -2.9, 3.3
    kutu(DX0, DX1, -6, AY, -0.05, 0, dokulu("herringbone_parquet", 2.4, (0.86, 0.80, 0.73), (0.30, 0.62), yon=0, kabart=0.6), 0)
    kutu(DX0 - 0.2, DX1, AY, AY + 0.1, 0, T, SIVA, 0)
    kutu(DX0 - 0.2, DX1 + 0.1, -6, AY + 0.1, T, T + 0.05, SIVA, 0)
    kutu(DX1, DX1 + 0.1, -6, AY, 0, T, SIVA, 0)
    p = (-2.9, 1.35, 0.95, 2.45)
    sol_duvar(DX0, AY, -6, T, p, SIVA)
    pencere(DX0, *p, 4, 5.5)
    # Arka sıra: alt dolap, ince tezgâh, raf; sağda boy dolap
    for i in range(6):
        a = DX0 + 0.02 + i * 0.66
        kutu(a, a + 0.655, AY - 0.58, AY, 0.09, 0.86, MESE, 0.0015)
        kutu(a + 0.18, a + 0.475, AY - 0.598, AY - 0.58, 0.815, 0.823, PIRINC, 0.001)
    kutu(DX0, DX0 + 3.98, AY - 0.52, AY, 0, 0.09, KOYU, 0)
    TEZGAH = dokulu("terrazzo_tiles", 3.0, (1.0, 0.97, 0.92), (0.25, 0.5), kabart=0.1, solgun=0.5)
    kutu(DX0, DX0 + 3.98, AY - 0.60, AY, 0.875, 0.905, TEZGAH, 0.002)
    for i in range(4):
        a = DX0 + 4.0 + i * 0.55
        kutu(a, a + 0.545, AY - 0.62, AY, 0.09, 2.45, MESE, 0.0015)
        kutu(a + (0.505 if i % 2 == 0 else 0.03), a + (0.515 if i % 2 == 0 else 0.04), AY - 0.645, AY - 0.62, 0.95, 1.50, PIRINC, 0.001)
    kutu(DX0 + 4.0, DX1, AY - 0.58, AY, 0, 0.09, KOYU, 0)
    kutu(DX0 + 4.0, DX1, AY - 0.60, AY, 2.45, T, SIVA, 0)
    kutu(-2.3, 0.85, AY - 0.24, AY, 1.52, 1.555, CEVIZ, 0.002)
    for ad, x, o in (("ceramic_vase_01", -1.72, 0.7), ("ceramic_vase_03", -1.48, 0.62), ("wooden_bowl_01", -0.72, 0.75), ("brass_vase_01", -0.28, 0.42), ("ceramic_vase_01", 0.42, 0.55)):
        model(ad, x, AY - 0.13, 1.555, x * 70, o)
    boru([(-0.55, AY - 0.13, 0.9), (-0.55, AY - 0.13, 1.18), (-0.55, AY - 0.17, 1.26), (-0.55, AY - 0.26, 1.27), (-0.55, AY - 0.32, 1.20)], 0.011, PIRINC)
    model("wooden_cutting_board", -1.35, AY - 0.06, 0.905, 0, 1.0, yatik=(80, 0))
    model("potted_plant_02", 0.62, AY - 0.30, 0.905, 120, 0.5)
    # Ada üstü
    model("wooden_bowl_01", 0.42, 0.10, Z, 40, 1.05)
    for i, (dx, dy, dz) in enumerate(((0.045, 0.02, 0.035), (-0.05, 0.035, 0.035), (-0.005, -0.055, 0.035), (0.0, 0.01, 0.085))):
        model("lemon", 0.42 + dx, 0.10 + dy, Z + dz, i * 77, 0.92, yatik=(80, i * 40))
    model("ceramic_vase_01", 0.92, 0.22, Z, 10, 0.85)
    model("pachira_aquatica_01", 0.92, 0.22, Z + 0.28, 200, 0.75, "_b")
    model("wooden_cutting_board", -0.42, -0.02, Z, 24, 0.95)
    model("tea_set_01", -0.44, -0.02, Z + 0.037, 20, 1.0, "cup_small_01")
    for x in (-0.62, 0.62):
        model("modern_ceiling_lamp_01", x, 0, T - 0.95, 0, 1.0)
        kure(x, 0, T - 0.95 + 0.17, 0.05, malzeme("ampul", (1, 0.74, 0.45), 0.3, 0, 9))
    model("bar_chair_round_01", 1.78, -0.15, 0, -70, 1.0)
    gunes((0.76, 0.34, -0.55), 4.5, 2.0)
    isik((DX0 - 0.3, -0.8, 1.7), (0.2, 0.1, 0.6), 4.1, 1.5, 70, (0.95, 0.975, 1))
    ortam("hotel_room", 1.1, 0)
    kamera((-2.0, -4.7, 1.62), (0.02, 0.2), 43, -0.125, 4.6, 5.6)


# ---- Çizim ----
sahne.render.engine = "CYCLES"
c = sahne.cycles
c.samples, c.use_denoising, c.use_adaptive_sampling = ORNEK, True, True
c.sample_clamp_indirect = 8
c.max_bounces = 10
c.diffuse_bounces = 5
c.caustics_reflective = c.caustics_refractive = False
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
sahne.render.use_persistent_data = True
sahne.render.film_transparent = False
sahne.render.image_settings.file_format = "OPEN_EXR"
sahne.render.image_settings.color_depth = "32"
sahne.render.image_settings.color_mode = "RGBA"


def tas_malzemesi(tur):
    """Kameranın gördüğü taş türe göre değişir; odanın geri kalanı hep orta tonlu taş görür (ışık sekmesi dört görselde aynı kalsın)."""
    m = bpy.data.materials.new(tur)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    son, d, k, yol = (t.nodes.new(f"ShaderNode{n}") for n in ("OutputMaterial", "BsdfDiffuse", "MixShader", "LightPath"))
    d.inputs["Color"].default_value = (0.45, 0.44, 0.42, 1)
    if tur == "sahne":
        y = t.nodes.new("ShaderNodeHoldout")
    elif tur == "isik":
        y = t.nodes.new("ShaderNodeBsdfDiffuse")
        y.inputs["Color"].default_value = (1, 1, 1, 1)
    else:
        y = t.nodes.new("ShaderNodeBsdfPrincipled")
        y.inputs["Base Color"].default_value = (0, 0, 0, 1)
        y.inputs["Roughness"].default_value = 0.06 if tur == "parlak" else 0.36
    t.links.new(yol.outputs["Is Camera Ray"], k.inputs[0])
    t.links.new(d.outputs[0], k.inputs[1])
    t.links.new(y.outputs[0], k.inputs[2])
    t.links.new(k.outputs[0], son.inputs[0])
    return m


cikan = {}
for tur in ("isik", "parlak", "honlu", "sahne"):
    m = tas_malzemesi(tur)
    for o in TAS:
        o.data.materials.clear()
        o.data.materials.append(m)
    sahne.render.film_transparent = tur == "sahne"
    yol = f"{CIKTI}/{AD}-{tur}.exr"
    sahne.render.filepath = yol
    if ORNEK:  # 0: çizilmiş EXR'ler yeniden kodlanır
        bpy.ops.render.render(write_still=True)
    g = bpy.data.images.load(yol)
    p = np.empty(GEN * YUK * 4, np.float32)
    g.pixels.foreach_get(p)
    cikan[tur] = p.reshape(YUK, GEN, 4)

# Pozlama taşa göre: taşa düşen ışığın orta değeri 0,8 olur (damar parlamada kaybolmaz). Işığın renk sapmasının
# çoğu alınır, yoksa beyaz mermer sarı görünür; kalan pay odanın sıcaklığıdır.
a = np.clip(cikan["sahne"][..., 3:], 0, 1)
t = cikan["isik"][..., :3][a[..., 0] < 0.02]
parlaklik = t @ np.array([0.2126, 0.7152, 0.0722], np.float32)
orta = np.median(t, 0)
kazanc = (orta.mean() / orta) ** 0.75 * 0.8 / np.percentile(parlaklik, 55)
print("POZ", AD, kazanc.round(3), "isik %5/50/95:", (np.percentile(parlaklik, [5, 50, 95]) * kazanc.mean()).round(2))


def yay(p):
    """3x3 toplam: taş kenarında rengi en yakın sahne pikselinden almak için."""
    for e in (0, 1):
        p = np.roll(p, 1, e) + p + np.roll(p, -1, e)
    return p


for tur, p in cikan.items():
    renk = p[..., :3]
    if tur == "sahne":
        # Yarı saydam kenarda renk / alfa bölümü gürültüyü büyütür (renkli çizgi); dolu komşuların rengi kullanılır.
        dolu = (a > 0.98).astype(np.float32)
        komsu, adet = renk * dolu, dolu
        for _ in range(2):
            komsu, adet = yay(komsu), yay(adet)
        renk = np.where(a > 0.98, renk, np.where(adet > 0, komsu / np.maximum(adet, 1e-6), renk / np.maximum(a, 1e-2)))
    renk = renk * kazanc
    if tur == "isik":
        # Güneş vuran taşta damar yanmasın: 0,9 üstü yumuşakça 1,3'e sıkışır.
        l = np.maximum(renk @ np.array([0.2126, 0.7152, 0.0722], np.float32), 1e-4)[..., None]
        renk = renk * np.where(l > 0.9, 0.9 + 0.4 * np.tanh((l - 0.9) / 0.8), l) / l
    # Doğrusal değer → karekök kodlama (koyu tonlarda yeterli ayrıntı).
    kod = np.sqrt(np.clip(renk / TAVAN, 0, 1))
    son = np.concatenate([kod, a if tur == "sahne" else np.ones_like(a)], 2)
    np.flipud((son * 255 + 0.5).astype(np.uint8)).tofile(f"{CIKTI}/{AD}-{tur}.rgba")

bpy.context.view_layer.update()  # çizim atlandığında kameranın yeri henüz işlenmemiştir
yuzeyler = []
for en, boy, k, kay in YUZEY:
    n = [world_to_camera_view(sahne, sahne.camera, p) for p in k]
    y = {"enCm": en, "boyCm": boy, "dik": boy > 200, "kose": [[round(v.x, 5), round(1 - v.y, 5)] for v in n]}
    if kay:
        y["devam"] = {"x": kay[0][0], "y": kay[0][1], "enCm": kay[1][0], "boyCm": kay[1][1]}
    yuzeyler.append(y)
with open(f"{CIKTI}/{AD}.json", "w") as f:
    json.dump({"en": GEN, "boy": YUK, "yuzeyler": yuzeyler}, f)
print("TAMAM", AD)
