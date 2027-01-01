import { describe, expect, it, vi } from "vitest";
import type { Sahne } from "./gorunurluk";
import { vurguUygula } from "./vurgu";
import { yuzeyleriIsle } from "./yuzey-dokusu";

const SHADER = { vertexShader: "#include <begin_vertex>", fragmentShader: "#include <color_fragment>\n#include <metalnessmap_fragment>" };
const malzeme = (name: string, ek = {}) => ({
  name, isMeshStandardMaterial: true, transparent: false, opacity: 1, depthWrite: true, needsUpdate: false, userData: {} as Record<string, unknown>, ...ek,
});
type M = ReturnType<typeof malzeme> & { onBeforeCompile?: (s: object) => void; customProgramCacheKey?: () => string };

function kur(ms: M[]) {
  const model = { traverse: (f: (n: unknown) => void) => ms.forEach((material) => f({ isMesh: true, visible: true, material, scale: { x: 2 }, userData: {} })) };
  const sahne = { model, queueRender: vi.fn(), queueShadowRender: vi.fn() };
  return { el: { [Symbol("scene")]: sahne }, sahne: sahne as unknown as Sahne };
}
const derle = (m: M) => {
  const s = { uniforms: {} as Record<string, { value: unknown }>, ...SHADER };
  m.onBeforeCompile?.(s);
  return s;
};

describe("yüzey dokusu ve seçim mavisi", () => {
  it("doku opak malzemeye bir kez eklenir, cama dokunmaz; gerçek ölçüyü kullanır", () => {
    const [a, cam]: M[] = [malzeme("govde"), malzeme("kapak", { transparent: true })];
    const { el } = kur([a, cam]);
    expect(yuzeyleriIsle(el)).toBe(1);
    expect(yuzeyleriIsle(el)).toBe(0);
    expect(derle(a).fragmentShader).toContain("yGurultu");
    expect(derle(a).uniforms.yOlcek.value).toBe(2);
    expect(cam.onBeforeCompile).toBeUndefined();
    expect(yuzeyleriIsle({})).toBe(0);
  });

  it("dokulu parça seçilince mavi olur, seçim kalkınca yalnızca dokusu kalır", () => {
    const m: M = malzeme("govde");
    const { el, sahne } = kur([m, malzeme("motor")]);
    yuzeyleriIsle(el);
    const anahtar = m.customProgramCacheKey!();
    vurguUygula(sahne, new Set(["govde", "motor"]), "govde");
    expect(derle(m).fragmentShader).toContain("0.36");
    expect(derle(m).fragmentShader).toContain("yGurultu");
    expect(m.customProgramCacheKey!()).not.toBe(anahtar);
    vurguUygula(sahne, new Set(["govde", "motor"]), null);
    expect(derle(m).fragmentShader).not.toContain("0.36");
    expect(derle(m).fragmentShader).toContain("yGurultu");
    expect(m.customProgramCacheKey!()).toBe(anahtar);
  });

  it("dokusuz malzemede seçim kalkınca özgün işlevler geri gelir", () => {
    const m: M = malzeme("govde");
    const { sahne } = kur([m]);
    vurguUygula(sahne, new Set(["govde"]), "govde");
    expect(Object.hasOwn(m, "onBeforeCompile")).toBe(true);
    vurguUygula(sahne, new Set(["govde"]), null);
    expect(Object.hasOwn(m, "onBeforeCompile")).toBe(false);
  });
});
