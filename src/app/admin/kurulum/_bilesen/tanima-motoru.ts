// Sahip: A. Taranmış PDF'in sayfalarını tarayıcıda görüntüye çevirip metnini tanır. Her şey bu bilgisayarda çalışır (public/ocr,
// scripts/ocr/kopyala.mjs): kılavuz dışarı gönderilmez.
import { EK_ISARETI, type KatmanSayfasi } from "@/lib/manual/metin-katmani";
import { TANIMA_DILI, metinDurumu, satirlaraBol, type MotorBloklari, type TaninanSatir } from "@/modules/kurulum/tanima";

const COZUNURLUK = 300;
const EN_COK_KENAR = 5000; // büyük çizim sayfası belleği doldurmasın
const PARALEL = 3;

export interface TaninanSayfa {
  sayfa: number;
  aci: number;
  en: number;
  boy: number;
  /** Eğriliği düzeltilmiş sayfa görüntüsü (blob adresi). */
  resim: string;
  /** Sayfa pikselinden PDF puntosuna: [x, y] = m · (px, py, 1). */
  m: [number, number, number, number, number, number];
  satirlar: TaninanSatir[];
}

async function ac(dosya: Blob) {
  const { getDocumentProxy, registerImageDecoders } = await import("unpdf");
  // Faks (CCITT), JBIG2 ve JPEG 2000 taramalar: çözücü yoksa sayfa hata vermeden boş çizilir.
  registerImageDecoders();
  return getDocumentProxy(new Uint8Array(await dosya.arrayBuffer()));
}

/** Açılamayan dosyada null (parolalı/bozuk): nedenini kaydetme adımı söyler. */
export async function metinDurumuOku(dosya: Blob) {
  try {
    const pdf = await ac(dosya);
    try {
      const karakter: number[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const t = await (await pdf.getPage(n)).getTextContent();
        karakter.push(t.items.reduce((a, i) => a + ("str" in i ? i.str.replace(/\s/g, "").length : 0), 0));
      }
      return { ...metinDurumu(karakter), sayfa: pdf.numPages };
    } finally {
      await pdf.loadingTask.destroy();
    }
  } catch {
    return null;
  }
}

const blobYap = (t: HTMLCanvasElement) =>
  new Promise<Blob>((ok, red) => t.toBlob((b) => (b ? ok(b) : red(new Error("görüntü"))), "image/jpeg", 0.85));

export async function sayfalariTani(
  dosya: Blob,
  sayfalar: number[],
  dil: string,
  bitti: (s: TaninanSayfa) => void,
  sinyal: AbortSignal,
): Promise<void> {
  const [pdf, { createWorker }] = await Promise.all([ac(dosya), import("tesseract.js")]);
  const kuyruk = [...sayfalar];
  const calis = async () => {
    const isci = await createWorker(TANIMA_DILI[dil] ?? "eng", 1, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr",
      langPath: "/ocr",
      workerBlobURL: false,
      cacheMethod: "none",
    });
    try {
      for (let n = kuyruk.shift(); n && !sinyal.aborted; n = kuyruk.shift()) {
        const sayfa = await pdf.getPage(n);
        const tek = sayfa.getViewport({ scale: 1 });
        const g = sayfa.getViewport({ scale: Math.min(COZUNURLUK / 72, EN_COK_KENAR / Math.max(tek.width, tek.height)) });
        const tuval = document.createElement("canvas");
        tuval.width = Math.round(g.width);
        tuval.height = Math.round(g.height);
        await sayfa.render({ canvas: tuval, viewport: g }).promise;
        const { data } = await isci.recognize(tuval, { rotateAuto: true }, { blocks: true, imageColor: true, text: false });
        // Motor eğri sayfayı düzeltip okur; satır konumları düzeltilmiş görüntüye göredir, kullanıcıya da o gösterilir.
        let resim = tuval;
        if (data.imageColor) {
          const im = await createImageBitmap(veriBlobu(data.imageColor));
          resim = document.createElement("canvas");
          resim.width = im.width;
          resim.height = im.height;
          resim.getContext("2d")!.drawImage(im, 0, 0);
          im.close();
        }
        const [ox, oy] = g.convertToPdfPoint(0, 0) as [number, number];
        const [ax, ay] = g.convertToPdfPoint(1, 0) as [number, number];
        const [bx, by] = g.convertToPdfPoint(0, 1) as [number, number];
        const s: TaninanSayfa = {
          sayfa: n,
          aci: sayfa.rotate,
          en: resim.width,
          boy: resim.height,
          resim: URL.createObjectURL(await blobYap(resim)),
          m: [ax - ox, bx - ox, ox, ay - oy, by - oy, oy],
          satirlar: satirlaraBol(data.blocks as unknown as MotorBloklari),
        };
        if (sinyal.aborted) URL.revokeObjectURL(s.resim);
        else bitti(s);
        sayfa.cleanup();
      }
    } finally {
      await isci.terminate();
    }
  };
  try {
    // Biri düşerse öbürleri de bitene kadar beklenir; belge erken kapatılmaz.
    const r = await Promise.allSettled(Array.from({ length: Math.min(PARALEL, sayfalar.length) }, calis));
    const hata = r.find((x) => x.status === "rejected");
    if (hata) throw hata.reason;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** data: adresini blob'a çevirir (CSP connect-src data: izni vermez, fetch kullanılamaz). */
function veriBlobu(adres: string): Blob {
  const [bas, govde] = adres.split(",");
  return new Blob([Uint8Array.from(atob(govde), (h) => h.charCodeAt(0))], { type: /data:([^;]+)/.exec(bas)?.[1] ?? "image/png" });
}

const yalin = (s: string) => s.normalize("NFKC").replace(/[\s\u{10000}-\u{10FFFF}]/gu, "");
/** Yazılan PDF geri okunur: denetlenen bir satır bile eksikse metin kullanılmaz (sessizce kaybolan uyarı olmasın). */
export async function metinTamMi(pdf: Blob, katman: KatmanSayfasi[]): Promise<boolean> {
  const belge = await ac(pdf);
  try {
    for (const k of katman) {
      const t = await (await belge.getPage(k.sayfa)).getTextContent();
      const okunan = yalin(t.items.map((i) => ("str" in i ? i.str : "")).join(""));
      if (k.satirlar.some((l) => !okunan.includes(yalin(l.metin)))) return false;
    }
    return true;
  } finally {
    await belge.loadingTask.destroy();
  }
}

/** Denetlenmiş satırlar + kullanıcının eklediği eksik satırlar (sayfanın altına yazılır). */
export function katmanYap(s: TaninanSayfa, metinler: string[], ek: string): KatmanSayfasi {
  const [a, b, c, d, e, f] = s.m;
  const olcek = Math.hypot(a, d);
  const nokta = (x: number, y: number) => ({ x: a * x + b * y + c, y: d * x + e * y + f });
  const satirlar = s.satirlar.map((l, i) => ({ metin: metinler[i], ...nokta(l.x0, l.taban), genislik: (l.x1 - l.x0) * olcek, boy: l.boy * olcek }));
  const ekler = ek.split("\n").map((m) => m.trim()).filter(Boolean);
  if (ekler.length) {
    // PDF okuyucu sayfa dışındaki yazıyı atar: ek satırlar son satırla sayfa sonu arasına sığacak boyda yazılır.
    const alt = Math.min(Math.max(0, ...s.satirlar.map((l) => l.y1)), s.boy * 0.97);
    const adim = Math.min((s.boy - alt) / (ekler.length + 1), 1.3 * (s.satirlar[0]?.boy ?? s.boy / 80));
    const boy = adim / 1.3;
    const x = s.en * 0.1;
    ekler.forEach((metin, k) => {
      satirlar.push({ metin: EK_ISARETI + metin, ...nokta(x, alt + adim * (k + 1)), genislik: Math.min(metin.length * 0.5 * boy, s.en * 0.8) * olcek, boy: boy * olcek });
    });
  }
  return { sayfa: s.sayfa, aci: s.aci, satirlar };
}
