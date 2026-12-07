// Sahip: B. Satış takibi (satis/takip.csv) ve haftalık demo gönderim kuyruğu.
// Mesajlar OTOMATİK GÖNDERİLMEZ: kuyruk, satış bloğunda elle gönderilecek demoları mesajı ve paylaşım bağlantısıyla
// sıralar; gönderen ortak `asama` komutuyla işler. Telefon/e-posta saklanmaz (WhatsApp bağlantısı numarasızdır).
import { csvAlan, TAKIP_BASLIK } from "./tanim";

export const ASAMALAR = ["demo_hazir", "gonderildi", "gorusme", "pilot", "kapandi"] as const;
export type Asama = (typeof ASAMALAR)[number];
/** kulvarlar.md: haftada 5 demo */
export const HAFTALIK_ADET = 5;

export interface TakipSatiri {
  tarih: string;
  firma: string;
  yetkili: string;
  kanal: string;
  asama: string;
  demo_url: string;
  sonraki_adim: string;
  sorumlu: string;
}

const SUTUNLAR = TAKIP_BASLIK.split(",") as (keyof TakipSatiri)[];

/** RFC 4180 CSV: tırnaklı alan, "" kaçışı, alan içinde virgül. Satır sonu alan içinde desteklenmez (yazarken temizlenir). */
export function csvSatirAyristir(satir: string): string[] {
  const alanlar: string[] = [];
  let i = 0;
  while (i <= satir.length) {
    if (satir[i] === '"') {
      let v = "";
      i++;
      while (i < satir.length) {
        if (satir[i] === '"' && satir[i + 1] === '"') {
          v += '"';
          i += 2;
        } else if (satir[i] === '"') {
          i++;
          break;
        } else v += satir[i++];
      }
      alanlar.push(v);
      i++; // virgül
    } else {
      const son = satir.indexOf(",", i);
      const bit = son === -1 ? satir.length : son;
      alanlar.push(satir.slice(i, bit));
      i = bit + 1;
    }
  }
  return alanlar;
}

/** csvAlan formül önekini (') geri almaz: görüntüleme için olduğu gibi kalır. */
export function takipOku(metin: string): TakipSatiri[] {
  const satirlar = metin.split(/\r?\n/).filter((s) => s.trim() !== "");
  if (satirlar[0]?.trim() !== TAKIP_BASLIK) throw new Error("satis/takip.csv başlığı beklenenden farklı.");
  return satirlar.slice(1).map((s, n) => {
    const a = csvSatirAyristir(s);
    if (a.length !== SUTUNLAR.length) throw new Error(`satis/takip.csv ${n + 2}. satır ${a.length} sütun (beklenen ${SUTUNLAR.length}).`);
    return Object.fromEntries(SUTUNLAR.map((k, i) => [k, a[i]])) as unknown as TakipSatiri;
  });
}

export function takipYaz(satirlar: TakipSatiri[]): string {
  return [TAKIP_BASLIK, ...satirlar.map((s) => SUTUNLAR.map((k) => csvAlan(s[k] ?? "")).join(","))].join("\n") + "\n";
}

/** demo_url'den firma slug'ı: https://site/demo/<firma>/<model> */
export function demoFirmasi(demoUrl: string): string | null {
  try {
    const p = new URL(demoUrl).pathname.split("/").filter(Boolean);
    return p[0] === "demo" && p[1] ? p[1] : null;
  } catch {
    return null;
  }
}

export interface KuyrukOgesi {
  satir: TakipSatiri;
  firmaSlug: string;
  silinme: string;
}

/**
 * Gönderilecek sıradaki demolar: aşaması demo_hazir, demo dosyası var ve süresi dolmamış (silinmeye en az 3 gün),
 * en eski hazırlanan önce. `demolar`: firma slug → silinme tarihi.
 */
export function kuyruk(satirlar: TakipSatiri[], demolar: Map<string, string>, bugun: string, adet = HAFTALIK_ADET): KuyrukOgesi[] {
  const sinir = new Date(`${bugun}T00:00:00Z`);
  sinir.setUTCDate(sinir.getUTCDate() + 3);
  const enAz = sinir.toISOString().slice(0, 10);
  return satirlar
    .filter((s) => s.asama === "demo_hazir")
    .map((s) => ({ satir: s, firmaSlug: demoFirmasi(s.demo_url) ?? "", silinme: demolar.get(demoFirmasi(s.demo_url) ?? "") ?? "" }))
    .filter((o) => o.firmaSlug && o.silinme && o.silinme > enAz)
    .sort((a, b) => a.satir.tarih.localeCompare(b.satir.tarih) || a.firmaSlug.localeCompare(b.firmaSlug))
    .slice(0, Math.max(0, adet));
}

/** Numarasız WhatsApp paylaşım bağlantısı: alıcı WhatsApp'ta seçilir, numara hiçbir yerde saklanmaz. */
export function whatsappPaylasim(mesaj: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mesaj)}`;
}

const SONRAKI: Record<Asama, (bugun: string) => string> = {
  demo_hazir: () => "satış bloğunda gönder",
  gonderildi: (b) => `${gunEkle(b, 3)}: yanıt yoksa bir kez hatırlat`,
  gorusme: () => "pilot teklifi gönder",
  pilot: () => "pilot yayına al; dönem sonu raporu (/admin/rapor)",
  kapandi: () => "",
};

function gunEkle(t: string, n: number): string {
  const d = new Date(`${t}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Firmanın demo satırının aşamasını günceller (tarih = bugün, sonraki adım aşamaya göre).
 * Geri gitmeye izin vermez (kapandi hariç: her aşamadan kapanabilir).
 */
export function asamaGuncelle(
  satirlar: TakipSatiri[],
  firmaSlug: string,
  yeni: Asama,
  bugun: string,
  ek: { kanal?: string; not?: string } = {},
): TakipSatiri[] {
  const idx = satirlar.findIndex((s) => demoFirmasi(s.demo_url) === firmaSlug);
  if (idx === -1) throw new Error(`satis/takip.csv'de ${firmaSlug} demosu yok (önce: npm run demo -- hazirla … --takip).`);
  const s = satirlar[idx];
  const eski = ASAMALAR.indexOf(s.asama as Asama);
  const hedef = ASAMALAR.indexOf(yeni);
  if (hedef === eski) throw new Error(`${firmaSlug} zaten "${s.asama}" aşamasında.`);
  if (yeni !== "kapandi" && eski !== -1 && hedef < eski) {
    throw new Error(`${firmaSlug} zaten "${s.asama}" aşamasında; "${yeni}" geri adım olur.`);
  }
  const sonraki = ek.not?.trim() || SONRAKI[yeni](bugun);
  const kopya = [...satirlar];
  kopya[idx] = { ...s, tarih: bugun, asama: yeni, kanal: ek.kanal ?? s.kanal, sonraki_adim: sonraki };
  return kopya;
}

export interface Donusum {
  sayilar: Record<string, number>;
  /** Gönderilen (gonderildi ve ötesi) */
  gonderilen: number;
  /** gonderilen → görüşme yüzdesi */
  gorusmeOrani: number | null;
  /** görüşme → pilot yüzdesi */
  pilotOrani: number | null;
}

/** kulvarlar.md "Ölçü": gönderilen demo → görüşme → pilot. Kapananlar aşamasını bilmediğimiz için yalnız sayılır. */
export function donusum(satirlar: TakipSatiri[]): Donusum {
  const sayilar: Record<string, number> = Object.fromEntries(ASAMALAR.map((a) => [a, 0]));
  for (const s of satirlar) sayilar[s.asama] = (sayilar[s.asama] ?? 0) + 1;
  const gonderilen = sayilar.gonderildi + sayilar.gorusme + sayilar.pilot;
  const gorusme = sayilar.gorusme + sayilar.pilot;
  const oran = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
  return { sayilar, gonderilen, gorusmeOrani: oran(gorusme, gonderilen), pilotOrani: oran(sayilar.pilot, gorusme) };
}
