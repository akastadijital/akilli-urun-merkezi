import { readFileSync, statSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sahneBul, type Sahne } from "./gorunurluk";
import { ornekModel } from "./katalog";
import { KONTROL_METNI } from "./kontrol-metni";
import { olcuKoseleri, olcuMetni } from "./olcu";
import { camdanGecerek, SOLUK, vurguUygula } from "./vurgu";

type Boya = { onBeforeCompile?: (s: { fragmentShader: string }) => void };
const malzeme = (name: string) => ({ name, transparent: false, opacity: 1, depthWrite: true, needsUpdate: false }) as Boya & {
  name: string;
  transparent: boolean;
  opacity: number;
  depthWrite: boolean;
  needsUpdate: boolean;
};
/** Malzemenin gölgelendiricisi seçili parça mavisine boyuyor mu? */
const mavi = (m: Boya) => {
  const s = { fragmentShader: "#include <color_fragment>\n" };
  m.onBeforeCompile?.(s);
  return s.fragmentShader.includes("diffuseColor.rgb = mix(");
};
const sahneYap = (m: ReturnType<typeof malzeme>[]) =>
  ({ model: { traverse: (f: (n: unknown) => void) => m.forEach((material) => f({ isMesh: true, material })) }, queueRender: vi.fn(), queueShadowRender: vi.fn() }) as unknown as Sahne;

describe("parça vurgusu", () => {
  const e = new Set(["govde", "kapak"]);

  it("seçili parça mavileşir, kalanlar solar; seçim kalkınca her şey özgün", () => {
    const m = [malzeme("govde"), malzeme("kapak"), malzeme("etiketsiz")];
    const s = sahneYap(m);
    vurguUygula(s, e, "kapak");
    expect(m[1]).toMatchObject({ transparent: false, opacity: 1 });
    expect(m.map(mavi)).toEqual([false, true, false]);
    for (const x of [m[0], m[2]]) expect(x).toMatchObject({ transparent: true, opacity: SOLUK, depthWrite: true });
    // Parçadan parçaya geçiş birikmez.
    vurguUygula(s, e, "govde");
    expect(m.map(mavi)).toEqual([true, false, false]);
    vurguUygula(s, e, "kapak");
    expect(m[0].opacity).toBe(SOLUK);
    vurguUygula(s, e, null);
    for (const x of m) {
      expect(x).toMatchObject({ transparent: false, opacity: 1 });
      expect(Object.hasOwn(x, "onBeforeCompile")).toBe(false);
    }
  });

  it("modelde olmayan parça seçilirse makine solmaz", () => {
    const m = [malzeme("govde")];
    vurguUygula(sahneYap(m), e, "kapak");
    expect(m[0]).toMatchObject({ transparent: false, opacity: 1 });
  });

  it("cam dokunmayı geçirir, arkası boşsa kendisi seçilir; solan parça cam sayılmaz", () => {
    const cam = { ...malzeme("kapak"), transparent: true, opacity: 0.2 };
    const m = [cam, malzeme("govde")];
    const dugum = m.map((material) => ({ isMesh: true, material, userData: {} as { noHit?: boolean } }));
    const s = { model: { traverse: (f: (n: unknown) => void) => dugum.forEach(f) }, queueRender: vi.fn(), queueShadowRender: vi.fn() } as unknown as Sahne;
    const isabet = (adlar: string[]) => () => dugum.find((d) => adlar.includes(d.material.name) && !d.userData.noHit)?.material.name ?? null;
    expect(camdanGecerek(s, isabet(["kapak", "govde"]))).toBe("govde");
    expect(camdanGecerek(s, isabet(["kapak"]))).toBe("kapak");
    vurguUygula(s, e, "kapak");
    expect(cam.opacity).toBeGreaterThanOrEqual(0.5); // seçilen cam görünür
    expect(camdanGecerek(s, isabet(["govde"]))).toBe("govde");
    expect(dugum.every((d) => !d.userData.noHit)).toBe(true);
  });

  it("sahnesi olmayan öğede sahneBul null döner", () => expect(sahneBul({})).toBeNull());
});

it("three.js gölgelendiricisinde boyama satırı durur (kütüphane yükseltmesinde kırılırsa haber verir)", () => {
  const kaynak = readFileSync("node_modules/three/src/renderers/shaders/ShaderLib/meshphysical.glsl.js", "utf8");
  expect(kaynak.split("#include <color_fragment>")).toHaveLength(2);
});

describe("ölçüler", () => {
  const o = { boyut: { x: 1.806, y: 1.752, z: 0.813 }, merkez: { x: 0, y: 0.876, z: 0 } };

  it("kullanıcının dilinde; küçük üründe cm; Arapçada Latin rakam", () => {
    expect(olcuMetni(o, "tr")).toEqual({ en: "1,81 m", derinlik: "0,81 m", yukseklik: "1,75 m" });
    expect(olcuMetni(o, "en").en).toBe("1.81 m");
    expect(olcuMetni({ ...o, boyut: { x: 0.425, y: 0.1, z: 0.2 } }, "de")).toEqual({ en: "42,5 cm", derinlik: "20,0 cm", yukseklik: "10,0 cm" });
    expect(olcuMetni(o, "ar").en).toMatch(/^1[.,]81 m$/);
  });

  it("çizgiler makinenin tabanından geçer, dikey çizgi tam yüksekliktedir", () => {
    const { a, b, c, d } = olcuKoseleri(o);
    expect([a.y, b.y, c.y]).toEqual([0, 0, 0]);
    expect(d.y - c.y).toBeCloseTo(1.752);
    expect(b.x).toBeGreaterThan(0.903);
  });
});

it("sıfırla düğmesinin görünen adı tam adının içinde geçer (sesle kullanım)", () => {
  const kaynak = readFileSync("src/modules/viewer3d/ModelViewer3D.tsx", "utf8").toLocaleLowerCase("tr");
  for (const t of Object.values(KONTROL_METNI)) expect(kaynak).toContain(t.sifirla.toLocaleLowerCase("tr"));
});

it("örnek modelin yazılı boyutu dosyayla aynı; açılış karesi ve ışık haritası var, hafif", () => {
  const m = ornekModel("pk-200", "tr")!;
  const boyut = statSync("public/3d/ornek-pk-200.glb").size;
  expect(m.boyut).toBe(boyut);
  expect(readFileSync("supabase/seed.sql", "utf8")).toContain(`'/3d/ornek-pk-200.glb', ${boyut} from`);
  expect(boyut).toBeLessThan(512 * 1024); // 3G'de de kendiliğinden yüklenen sınır (UCG_BAYT)
  expect(statSync(`public${m.gorsel}`).size).toBeLessThan(80 * 1024);
  expect(statSync("public/3d/studyo.hdr").size).toBeLessThan(40 * 1024);
});

describe("stüdyo ışığı inmezse", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const dene = async (f: () => Promise<Response>) => {
    vi.resetModules();
    vi.stubGlobal("fetch", f);
    return (await import("./studyo")).studyoIsigi();
  };

  it("ağ hatası, 404 ve HTML cevabında kütüphanenin nötr ışığı kullanılır; gerçek harita kabul edilir", async () => {
    expect(await dene(() => Promise.reject(new Error("ağ")))).toBe("neutral");
    expect(await dene(async () => new Response("yok", { status: 404 }))).toBe("neutral");
    expect(await dene(async () => new Response("<!doctype html>"))).toBe("neutral");
    expect(await dene(async () => new Response(readFileSync("public/3d/studyo.hdr")))).toBe("/3d/studyo.hdr");
  });
});
