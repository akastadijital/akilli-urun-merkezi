// Fotoğraf taş giydirmeye elverişli mi: çok karanlık ya da bulanık çekimde alıcı uyarılır, engellenmez.
import type { Resim } from "../cizim";

export type FotoUyarisi = "karanlik" | "bulanik";

/** 0..1 parlaklık (gamma'lı): kenar ararken göz gibi davranır. */
export function parlaklikCikar({ data, width, height }: Resim): Float32Array {
  const c = new Float32Array(width * height);
  for (let i = 0; i < c.length; i++) c[i] = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255;
  return c;
}

/** En keskin %2'lik noktaların kenar gücü: tek renk duvar fotoğrafı bulanık sayılmasın diye ortalama değil üst dilim. */
export function fotoUyarisi(p: Float32Array, g: number, y: number): FotoUyarisi | null {
  let toplam = 0;
  const kenar: number[] = [];
  for (let j = 1; j < y - 1; j += 2)
    for (let i = 1; i < g - 1; i += 2) {
      const k = j * g + i;
      toplam += p[k];
      kenar.push(Math.abs(4 * p[k] - p[k - 1] - p[k + 1] - p[k - g] - p[k + g]));
    }
  kenar.sort((a, b) => b - a);
  // Karanlıkta kenar da zayıflar: tek uyarı yeter.
  if (toplam / kenar.length < 0.17) return "karanlik";
  return kenar[Math.floor(kenar.length * 0.02)] < 0.045 ? "bulanik" : null;
}
