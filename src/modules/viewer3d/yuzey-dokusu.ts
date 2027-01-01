// Yüzeylerin ince dokusu: çelikte fırça izi, hepsinde hafif parlaklık değişimi. Resim dosyası
// yoktur, ekran kartı hesaplar; modele yazılmaz, yalnızca ekrandaki görünüştür (ölçü, renk ve AR dosyası değişmez).
// model-viewer genel bir yol sunmadığı için gorunurluk.ts'teki sahne kullanılır; sahne yoksa model bugünkü gibi görünür.
import { sahneBul } from "./gorunurluk";

type Golgeci = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };
type Malzeme = {
  isMeshStandardMaterial?: boolean;
  transparent?: boolean;
  userData: Record<string, unknown>;
  onBeforeCompile: (g: Golgeci) => void;
  customProgramCacheKey: () => string;
  needsUpdate: boolean;
};
type Mesh = { isMesh?: boolean; material?: unknown; scale: { x: number } };

const BASLIK = /* glsl */ `
varying vec3 vYuzeyYeri;
varying vec3 vYuzeyYonu;
float yKar(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float yGurultu(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(yKar(i), yKar(i + vec3(1,0,0)), f.x), mix(yKar(i + vec3(0,1,0)), yKar(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(yKar(i + vec3(0,0,1)), yKar(i + vec3(1,0,1)), f.x), mix(yKar(i + vec3(0,1,1)), yKar(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// İz bir pikselden inceyse söner: uzaktan titremez.
float ySonum(float siklik) { return 1. - smoothstep(.25, .9, length(fwidth(vYuzeyYeri)) * siklik); }
vec3 yFirca(vec3 p, vec3 n) { return abs(n.x) > .7 ? p * vec3(700., 700., 9.) : p * vec3(9., 700., 700.); }
`;
const PURUZ = /* glsl */ `
{
  vec3 yn = normalize(vYuzeyYonu);
  float celik = smoothstep(.4, .8, metalnessFactor);
  float leke = yGurultu(vYuzeyYeri * 9.) * .6 + yGurultu(vYuzeyYeri * 31.) * .4 - .5;
  float iz = (yGurultu(yFirca(vYuzeyYeri, yn)) - .5) * ySonum(700.) + (yGurultu(yFirca(vYuzeyYeri, yn) * .22) - .5) * ySonum(154.);
  roughnessFactor = clamp(roughnessFactor + leke * mix(.03, .05, celik) + celik * iz * .2, .04, 1.);
  diffuseColor.rgb *= 1. + celik * iz * .07;
}
`;
/** Modelin opak malzemelerine ince doku ekler; yüklenen model başına bir kez. Dokunulan malzeme sayısını döndürür. */
export function yuzeyleriIsle(el: object): number {
  const sahne = sahneBul(el);
  if (!sahne?.model) return 0;
  let n = 0;
  sahne.model.traverse((d) => {
    const mesh = d as unknown as Mesh;
    if (!mesh.isMesh) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Malzeme[]) {
      if (!m?.isMeshStandardMaterial || m.transparent || m.userData.yuzeyDokusu) continue;
      m.userData.yuzeyDokusu = true;
      const olcek = { value: mesh.scale.x };
      m.onBeforeCompile = (g) => {
        g.uniforms.yOlcek = olcek;
        g.vertexShader = `uniform float yOlcek;\nvarying vec3 vYuzeyYeri;\nvarying vec3 vYuzeyYonu;\n${g.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvYuzeyYeri = position * yOlcek;\nvYuzeyYonu = normal;")}`;
        g.fragmentShader = `${BASLIK}${g.fragmentShader.replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>${PURUZ}`)}`;
      };
      m.customProgramCacheKey = () => "yuzey-dokusu-1";
      m.needsUpdate = true;
      n++;
    }
  });
  if (n > 0) sahne.queueRender();
  return n;
}
