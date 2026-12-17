// Sahip: A. Panelden yüklenen GLB'nin sunucu denetimi (yalnızca Node). Yayına girecek dosya `npm run 3d -- hazirla`
// çıktısıyla aynı kurallardan geçer: GLB imzası, 5 MB, Khronos glTF doğrulayıcısı, parça etiketleri, birim, üçgen,
// dış çözücü. Hata varsa dosya yüklenmez; uyarılar kullanıcıya gösterilir.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import * as dogrulayici from "gltf-validator";
import { AZAMI_BAYT, ciktiDenetle, modelDenetle, type ModelOzeti } from "./hazirlik";

export interface GlbDenetimi {
  hatalar: string[];
  uyarilar: string[];
  ozet: ModelOzeti | null;
}

/** GLB 2.0 başlığı: "glTF" imzası, sürüm 2, başlıktaki uzunluk dosya boyutuyla aynı. Hata metni ya da null. */
export function glbBasligiDenetle(b: Uint8Array): string | null {
  if (b.length < 20) return "Dosya GLB değil (çok kısa).";
  const g = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (g.getUint32(0, true) !== 0x46546c67) return "Dosya GLB değil (glTF imzası yok). .gltf ise önce `npm run 3d -- hazirla` ile GLB'ye çevirin.";
  if (g.getUint32(4, true) !== 2) return "Yalnızca glTF 2.0 GLB kabul edilir.";
  if (g.getUint32(8, true) !== b.length) return "GLB bozuk: başlıktaki uzunluk dosya boyutuyla uyuşmuyor (yarım yüklenmiş olabilir).";
  return null;
}

type Mesaj = { code: string; message: string; severity: number; pointer?: string };
type Rapor = { issues: { numErrors: number; numWarnings: number; messages: Mesaj[] } };

/**
 * `beklenen`: ürünün veritabanındaki parts.tag listesi. Boşsa parça karşılaştırması yapılmaz (parçalar sonra
 * modelden eklenir). Model bellekte okunur; dosya hiçbir yere yazılmaz.
 */
export async function glbDenetle(b: Uint8Array, beklenen: readonly string[]): Promise<GlbDenetimi> {
  if (b.length > AZAMI_BAYT) {
    return { hatalar: [`Dosya ${(b.length / 1048576).toFixed(2)} MB, sınır 5 MB: \`npm run 3d -- hazirla --sadelestir\` ile küçültün.`], uyarilar: [], ozet: null };
  }
  const baslik = glbBasligiDenetle(b);
  if (baslik) return { hatalar: [baslik], uyarilar: [], ozet: null };

  const hatalar: string[] = [];
  const uyarilar: string[] = [];
  let rapor: Rapor;
  try {
    rapor = (await dogrulayici.validateBytes(b, { maxIssues: 50 })) as Rapor;
  } catch {
    return { hatalar: ["GLB okunamadı (glTF doğrulayıcısı dosyayı tanımadı)."], uyarilar: [], ozet: null };
  }
  const metin = (m: Mesaj) => `${m.code}${m.pointer ? ` (${m.pointer})` : ""}: ${m.message}`;
  const hataMesajlari = rapor.issues.messages.filter((m) => m.severity === 0);
  if (hataMesajlari.length > 0) {
    hatalar.push(
      `glTF doğrulayıcısı ${rapor.issues.numErrors} hata buldu (dosya bozuk ya da standart dışı; telefonda açılmayabilir): ${hataMesajlari
        .slice(0, 5)
        .map(metin)
        .join("; ")}`,
    );
  }
  const uyariMesajlari = rapor.issues.messages.filter((m) => m.severity === 1);
  if (uyariMesajlari.length > 0) {
    uyarilar.push(`glTF doğrulayıcısı ${rapor.issues.numWarnings} uyarı: ${uyariMesajlari.slice(0, 3).map(metin).join("; ")}`);
  }

  let doc;
  try {
    doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).readBinary(b);
  } catch {
    hatalar.push(
      "GLB okunamadı. Draco ya da meshopt sıkıştırmalıysa sıkıştırmasız dışa aktarıp `npm run 3d -- hazirla` ile hazırlayın.",
    );
    return { hatalar, uyarilar, ozet: null };
  }
  const d = modelDenetle(doc, beklenen.length > 0 ? beklenen : undefined);
  const c = ciktiDenetle(doc, b.length);
  hatalar.push(...d.hatalar, ...c.hatalar);
  uyarilar.push(...d.uyarilar, ...c.uyarilar);
  return { hatalar: [...new Set(hatalar)], uyarilar: [...new Set(uyarilar)], ozet: d.ozet };
}
