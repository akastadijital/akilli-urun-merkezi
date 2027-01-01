# Sahip: A. Modelin kendi üstüne düşen yumuşak gölgeyi, ekrandaki stüdyo ışığıyla hesaplar: her noktada
# (gerçekten gelen ışık) / (önünde hiçbir şey olmasa gelecek ışık). golge.ts sonucu modele yazar.
# Doğrudan çalıştırılmaz: npm run 3d -- golge <girdi.glb> <cikti.glb>
# blender -b -P golge-pisir.py -- <girdi.glb> <ara.glb> <golge.png> <studyo.hdr> <doku|kose> [kenar]
# doku: gölge ayrı resimde (az üçgenli model). kose: gölge köşe renginde (yoğun CAD ağı; yeni UV dosyayı ikiye katlardı).
# Saydam parça (cam) gölge düşürmez. Geçici zemin makinenin altını karartır; çıktıya girmez.
import sys

import bpy
import numpy as np
from mathutils import Vector

arg = sys.argv[sys.argv.index("--") + 1 :]
girdi, ara, resim, isik, tur = arg[:5]
kenar = int(arg[5]) if len(arg) > 5 else 2048
GIZLI = 0.06  # bundan karanlık nokta başka parçanın içindedir, hiç görünmez: komşusundan doldurulur

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=girdi, merge_vertices=False)
sahne = bpy.context.scene
parcalar = [o for o in sahne.objects if o.type == "MESH"]


def saydam(o):
    for m in o.data.materials:
        b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m and m.node_tree else None
        if b and (b.inputs["Alpha"].is_linked or b.inputs["Alpha"].default_value < 0.99):
            return True
    return False


opak = [o for o in parcalar if not saydam(o)]
for o in parcalar:
    if o not in opak:
        o.hide_render = True

koseler = [o.matrix_world @ Vector(c) for o in parcalar for c in o.bound_box]
en_az = Vector([min(k[i] for k in koseler) for i in range(3)])
en_cok = Vector([max(k[i] for k in koseler) for i in range(3)])
boy = (en_cok - en_az).length

beyaz = bpy.data.materials.new("golge_pisirme")
beyaz.use_nodes = True
b = next(n for n in beyaz.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
b.inputs["Base Color"].default_value = (0.5, 0.5, 0.5, 1)
b.inputs["Roughness"].default_value = 1
b.inputs["Specular IOR Level"].default_value = 0
asil = [(o, [s.material for s in o.material_slots]) for o in opak]

bpy.ops.object.select_all(action="DESELECT")
for o in opak:
    o.select_set(True)
bpy.context.view_layer.objects.active = opak[0]
if tur == "doku":
    # İkinci UV: bütün opak parçalar tek atlasta, ada çakışması yok. Birincisi (renk paleti) aynen kalır.
    for o in opak:
        if len(o.data.uv_layers) == 0:
            o.data.uv_layers.new(name="UVMap")
        o.data.uv_layers.active = o.data.uv_layers.new(name="golge")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=2 / kenar, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    dugum = beyaz.node_tree.nodes.new("ShaderNodeTexImage")
    beyaz.node_tree.nodes.active = dugum
else:
    for o in opak:
        o.data.color_attributes.active_color = o.data.color_attributes.new("golge", "FLOAT_COLOR", "POINT")
for o in opak:
    for s in o.material_slots:
        s.material = beyaz

bpy.ops.mesh.primitive_plane_add(size=boy * 4, location=((en_az.x + en_cok.x) / 2, (en_az.y + en_cok.y) / 2, en_az.z - boy * 0.0005))
zemin = bpy.context.object
zemin.data.materials.append(beyaz)
bpy.ops.object.select_all(action="DESELECT")
for o in opak:
    o.select_set(True)
bpy.context.view_layer.objects.active = opak[0]

sahne.render.engine = "CYCLES"
try:
    t = bpy.context.preferences.addons["cycles"].preferences
    t.compute_device_type = "OPTIX"
    t.get_devices()
    for d in t.devices:
        d.use = d.type != "CPU"
    sahne.cycles.device = "GPU"
except Exception as e:  # ekran kartı yoksa işlemciyle sürer
    print("GPU yok:", e)
dunya = bpy.data.worlds.new("studyo")
dunya.use_nodes = True
sahne.world = dunya
cevre = dunya.node_tree.nodes.new("ShaderNodeTexEnvironment")
cevre.image = bpy.data.images.load(isik)
zemin_isik = next(n for n in dunya.node_tree.nodes if n.type == "BACKGROUND")
dunya.node_tree.links.new(cevre.outputs["Color"], zemin_isik.inputs["Color"])
sahne.cycles.samples = 256 if tur == "doku" else 1024
sahne.cycles.diffuse_bounces = 3
sahne.render.bake.margin = 6


def pisir(gorunur):
    """Işık miktarı. gorunur=False: parçalar birbirine gölge düşürmez (paydadaki engelsiz ışık)."""
    for o in [*opak, zemin]:
        o.visible_diffuse = o.visible_shadow = gorunur
    if tur == "doku":
        img = bpy.data.images.new("golge", kenar, kenar, alpha=False, float_buffer=True)
        dugum.image = img
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="IMAGE_TEXTURES" if tur == "doku" else "VERTEX_COLORS")
    if tur == "doku":
        v = np.empty(kenar * kenar * 4, np.float32)
        img.pixels.foreach_get(v)
        return [v.reshape(kenar, kenar, 4)[..., 1]]
    hepsi = []
    for o in opak:
        v = np.empty(len(o.data.vertices) * 4, np.float32)
        o.data.color_attributes["golge"].data.foreach_get("color", v)
        hepsi.append(v.reshape(-1, 4)[:, 1].copy())
    return hepsi


golgeli, acik = pisir(True), pisir(False)
oran = [np.clip(np.where(a > 1e-4, g / np.maximum(a, 1e-4), 0), 0, 1) for g, a in zip(golgeli, acik)]


def doldur(v):
    """Gizli noktaları en yakın görünen komşuların ortalamasıyla doldurur (giderek kabalaşan ızgara)."""
    agirlik = (v > GIZLI).astype(np.float32)
    if v.shape[0] <= 2:
        return np.where(agirlik > 0, v, 1.0)
    t = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2).sum((1, 3))
    w = t(agirlik)
    kaba = doldur(np.where(w > 0, t(v * agirlik) / np.maximum(w, 1e-6), 0))
    return np.where(agirlik > 0, v, np.repeat(np.repeat(kaba, 2, 0), 2, 1))


if tur == "doku":
    son = doldur(oran[0])
    img = bpy.data.images.new("cikti", kenar, kenar, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([son, son, son, np.ones_like(son)]).astype(np.float32).ravel())
    img.filepath_raw = resim
    img.file_format = "PNG"
    img.save()
else:
    for o, v in zip(opak, oran):
        e = np.empty(len(o.data.edges) * 2, np.int64)
        o.data.edges.foreach_get("vertices", e)
        e = e.reshape(-1, 2)
        bos = v <= GIZLI
        for _ in range(12):
            if not bos.any():
                break
            top, say = np.zeros(len(v)), np.zeros(len(v))
            for x, y in ((0, 1), (1, 0)):
                np.add.at(top, e[:, x], np.where(bos[e[:, y]], 0, v[e[:, y]]))
                np.add.at(say, e[:, x], ~bos[e[:, y]])
            yeni = bos & (say > 0)
            v = np.where(yeni, top / np.maximum(say, 1), v)
            bos = bos & ~yeni
            if not yeni.any():
                break
        v = np.where(bos, 0.35, v)
        o.data.color_attributes["golge"].data.foreach_set("color", np.column_stack([v, v, v, np.ones_like(v)]).astype(np.float32).ravel())

for o, malzemeler in asil:
    for s, m in zip(o.material_slots, malzemeler):
        s.material = m
bpy.data.objects.remove(zemin)
bpy.ops.export_scene.gltf(
    filepath=ara, export_format="GLB", export_yup=True, export_apply=False, export_normals=True, export_texcoords=True,
    export_animations=False, export_vertex_color="ACTIVE" if tur == "kose" else "NONE", export_all_vertex_colors=False,
)
print("GOLGE TAMAM", len(opak), "parça")
