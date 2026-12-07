// Sahip: B. Satış demosu tanımı (demolar/<firma>/demo.json): biçim, doğrulama, demo adresi,
// gönderim mesajı ve satis/takip.csv satırı. Akış: .claude/skills/demo-hazirla, komutlar: scripts/demo/demo.ts
//
// İlkeler (skill kuralları): yalnızca herkese açık kaynak; her demo 30 gün içinde silinmek üzere etiketli;
// kaynakta olmayan iddia yok. Son kullanıcıdan kişisel veri alınmaz; `yetkili` yalnızca satış takibi içindir
// (hedef firmadaki muhatap) ve isteğe bağlıdır.

export const DEMO_SURUMU = 1;
export const DEMO_OMRU_GUN = 30;
export const DEMO_DILLERI = ["tr", "en", "de"] as const;
export type DemoDili = (typeof DEMO_DILLERI)[number];

export interface DemoKaynak {
  url: string;
  aciklama: string;
}

export interface DemoTanimi {
  surum: number;
  firma: { slug: string; ad: string; web: string };
  /** Demo edilen ürünün slug'ı: /demo/<firma>/<model> */
  model: string;
  /** Makinenin okunur adı, mesajda geçer (örn. "PK-200 paketleme makinesi") */
  makine: string;
  /** Neden bu model: en çok ihraç edilen / en karmaşık (bir satır) */
  secimGerekcesi: string;
  diller: DemoDili[];
  kaynaklar: DemoKaynak[];
  /** YYYY-AA-GG */
  olusturma: string;
  /** YYYY-AA-GG; olusturma'dan sonra ve en geç 30 gün içinde */
  silinme: string;
  yetkili?: string | null;
}

export interface DemoDenetimi {
  tanim: DemoTanimi | null;
  hatalar: string[];
  uyarilar: string[];
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const TARIH = /^\d{4}-\d{2}-\d{2}$/;
const GUN_MS = 86_400_000;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/** YYYY-AA-GG → UTC gece yarısı (ms); geçersizse null. 2026-02-30 gibi taşan tarihleri reddeder. */
export function tarihMs(t: string): number | null {
  if (!TARIH.test(t)) return null;
  const ms = Date.parse(`${t}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== t) return null;
  return ms;
}

export function gunEkle(t: string, gun: number): string {
  const ms = tarihMs(t);
  if (ms === null) throw new Error(`Geçersiz tarih: ${t}`);
  return new Date(ms + gun * GUN_MS).toISOString().slice(0, 10);
}

function httpsMi(u: unknown): u is string {
  if (!str(u)) return false;
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
}

/** demo.json'u doğrular. `hatalar` boşsa `tanim` güvenle kullanılabilir. */
export function denetleDemo(girdi: unknown): DemoDenetimi {
  const hatalar: string[] = [];
  const uyarilar: string[] = [];
  if (!isRec(girdi)) return { tanim: null, hatalar: ["demo.json bir JSON nesnesi olmalı."], uyarilar };

  if (girdi.surum !== DEMO_SURUMU) hatalar.push(`surum ${DEMO_SURUMU} olmalı.`);

  const f = girdi.firma;
  if (!isRec(f) || !str(f.slug) || !SLUG.test(f.slug) || !str(f.ad)) {
    hatalar.push("firma: {slug (küçük harf-tire), ad, web} gerekli.");
  } else if (!httpsMi(f.web)) {
    hatalar.push("firma.web https:// ile başlayan geçerli bir adres olmalı.");
  }
  if (!str(girdi.model) || !SLUG.test(girdi.model)) hatalar.push("model: ürün slug'ı (küçük harf-tire) gerekli.");
  if (!str(girdi.makine)) hatalar.push("makine: mesajda geçecek makine adı gerekli.");
  if (!str(girdi.secimGerekcesi)) hatalar.push("secimGerekcesi: neden bu model, bir satır gerekli.");

  const diller = girdi.diller;
  if (!Array.isArray(diller) || diller.length === 0 || !diller.every((d) => (DEMO_DILLERI as readonly unknown[]).includes(d))) {
    hatalar.push(`diller: ${DEMO_DILLERI.join("|")} değerlerinden en az biri.`);
  } else if (new Set(diller).size !== diller.length) {
    hatalar.push("diller tekrar içeriyor.");
  }

  const kaynaklar = girdi.kaynaklar;
  if (!Array.isArray(kaynaklar) || kaynaklar.length === 0) {
    hatalar.push("kaynaklar: en az bir herkese açık kaynak (url + aciklama) gerekli.");
  } else {
    kaynaklar.forEach((k, i) => {
      if (!isRec(k) || !httpsMi(k.url) || !str(k.aciklama)) {
        hatalar.push(`kaynaklar[${i}]: https url ve aciklama gerekli.`);
      }
    });
  }

  const olusturma = str(girdi.olusturma) ? tarihMs(girdi.olusturma) : null;
  const silinme = str(girdi.silinme) ? tarihMs(girdi.silinme) : null;
  if (olusturma === null) hatalar.push("olusturma YYYY-AA-GG olmalı.");
  if (silinme === null) hatalar.push(`silinme YYYY-AA-GG olmalı (en geç olusturma + ${DEMO_OMRU_GUN} gün).`);
  if (olusturma !== null && silinme !== null) {
    if (silinme <= olusturma) hatalar.push("silinme, olusturma'dan sonra olmalı.");
    else if (silinme - olusturma > DEMO_OMRU_GUN * GUN_MS) {
      hatalar.push(`Demo en fazla ${DEMO_OMRU_GUN} gün yaşar: silinme en geç ${gunEkle(girdi.olusturma as string, DEMO_OMRU_GUN)}.`);
    }
  }

  const y = girdi.yetkili;
  if (y !== undefined && y !== null && !str(y)) hatalar.push("yetkili: metin ya da null olmalı.");
  if (str(y) && (y.includes("@") || (y.match(/\d/g)?.length ?? 0) >= 7)) {
    hatalar.push("yetkili yalnızca ad olmalı; e-posta/telefon demo dosyasına yazılmaz.");
  }

  if (hatalar.length > 0) return { tanim: null, hatalar, uyarilar };
  if (!str(y)) uyarilar.push("yetkili boş: mesaj genel selamla başlar.");
  return { tanim: girdi as unknown as DemoTanimi, hatalar, uyarilar };
}

/** Demo adresi. Taban https olmalı (yerel deneme için http://localhost kabul edilir). */
export function demoAdresi(taban: string, tanim: Pick<DemoTanimi, "firma" | "model">): string {
  let u: URL;
  try {
    u = new URL(taban);
  } catch {
    throw new Error(`Geçersiz site adresi: ${taban}`);
  }
  const yerel = u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  if (u.protocol !== "https:" && !yerel) throw new Error("Site adresi https olmalı.");
  return `${u.origin}/demo/${tanim.firma.slug}/${tanim.model}`;
}

/** Gönderim mesajı (WhatsApp/LinkedIn): en fazla 4 cümle, randevu istemez, denemeye davet eder. */
export function gonderimMesaji(tanim: Pick<DemoTanimi, "firma" | "makine" | "yetkili">, adres: string): string {
  const selam = tanim.yetkili?.trim() ? `Merhaba ${tanim.yetkili.trim()},` : "Merhaba,";
  return [
    `${selam} ${tanim.firma.ad} ${tanim.makine} için herkese açık kılavuzunuzdan kısa bir dijital servis demosu hazırladık.`,
    "Telefonda açılan sayfada kullanıcı kendi dilinde soru soruyor; asistan yalnızca kılavuzdan, sayfa numarasıyla cevap veriyor.",
    `Kendi makinenizle deneyin: ${adres}`,
  ].join(" ");
}

export const TAKIP_BASLIK = "tarih,firma,yetkili,kanal,asama,demo_url,sonraki_adim,sorumlu";

/** CSV alanı: virgül, tırnak veya satır sonu varsa tırnakla; formül enjeksiyonunu (=,+,-,@) etkisizleştir. */
export function csvAlan(v: string): string {
  let s = v.replace(/\r?\n/g, " ");
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** satis/takip.csv satırı: demo hazır, gönderim haftalık satış bloğunda. */
export function takipSatiri(tanim: Pick<DemoTanimi, "firma" | "yetkili" | "olusturma">, adres: string, sorumlu: string): string {
  return [
    tanim.olusturma,
    tanim.firma.ad,
    tanim.yetkili ?? "",
    "whatsapp",
    "demo_hazir",
    adres,
    "satış bloğunda gönder",
    sorumlu,
  ]
    .map(csvAlan)
    .join(",");
}

/** Silinme tarihi bugün veya geçmişte olan demolar. */
export function suresiDolanlar<T extends Pick<DemoTanimi, "silinme">>(tanimlar: T[], bugun: string): T[] {
  const b = tarihMs(bugun);
  if (b === null) throw new Error(`Geçersiz tarih: ${bugun}`);
  return tanimlar.filter((t) => (tarihMs(t.silinme) ?? 0) <= b);
}
