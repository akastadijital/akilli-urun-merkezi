// Sahip: A. İki kılavuz revizyonu arasındaki fark: üreticiye onay öncesi "ne değişti" özeti.
// Risk işaretinin KALDIRILMASI en kritik değişikliktir: ayrıca öne çıkarılır (emniyet). Kırmızı uyarı kılavuzun
// kendi uyarı cümlesinden geldiği için (dayanaklı uyarı) yeni revizyonda hiçbir yerde kalmayan uyarı cümlesi de kritiktir.
import { uyariCumleleri } from "@/lib/ai/kilavuz-uyarisi";
import type { Paket, PaketHataKodu, PaketParca } from "./paket";

export type DegisimTuru = "eklendi" | "silindi" | "degisti" | "tasindi";

export interface ParcaDegisim {
  baslik: string;
  parcaEtiketi: string | null;
  tur: DegisimTuru;
  sayfaOnce?: number;
  sayfaSonra?: number;
  riskOnce?: boolean;
  riskSonra?: boolean;
}

export interface KodDegisim {
  kod: string;
  tur: "eklendi" | "silindi" | "degisti";
  alanlar?: string[];
}

export interface Fark {
  eski: { revizyon: string; dil: string };
  yeni: { revizyon: string; dil: string };
  parcalar: ParcaDegisim[];
  hataKodlari: KodDegisim[];
  /** Onaydan önce insanın mutlaka görmesi gerekenler */
  kritik: string[];
  degismeyen: number;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Aynı başlık+etiket birden çok kez geçerse sıra numarasıyla ayrılır. */
function anahtarla(parcalar: PaketParca[]): Map<string, PaketParca> {
  const sayac = new Map<string, number>();
  const m = new Map<string, PaketParca>();
  for (const p of parcalar) {
    const taban = `${norm(p.baslik)}|${p.parcaEtiketi ?? ""}`;
    const n = (sayac.get(taban) ?? 0) + 1;
    sayac.set(taban, n);
    m.set(`${taban}#${n}`, p);
  }
  return m;
}

function kodAlanlari(a: PaketHataKodu, b: PaketHataKodu): string[] {
  const f: string[] = [];
  if (norm(a.anlam) !== norm(b.anlam)) f.push("anlam");
  if (norm(a.olasiNeden ?? "") !== norm(b.olasiNeden ?? "")) f.push("olası neden");
  if (norm(a.cozumAdimlari ?? "") !== norm(b.cozumAdimlari ?? "")) f.push("çözüm adımları");
  if (a.sayfa !== b.sayfa) f.push("sayfa");
  return f;
}

export function farkHesapla(eski: Paket, yeni: Paket): Fark {
  const kritik: string[] = [];
  if (eski.urun.slug !== yeni.urun.slug)
    kritik.push(`Ürün farklı: ${eski.urun.slug} → ${yeni.urun.slug}. Aynı ürünün revizyonlarını karşılaştırın.`);
  if (eski.kilavuz.dil !== yeni.kilavuz.dil)
    kritik.push(`Dil farklı: ${eski.kilavuz.dil} → ${yeni.kilavuz.dil}. Aynı dilin revizyonlarını karşılaştırın.`);
  if (eski.kilavuz.revizyon === yeni.kilavuz.revizyon)
    kritik.push(
      `Revizyon numarası aynı (${yeni.kilavuz.revizyon}): yayınlanmış revizyon değiştirilemez, yeni numara verin.`,
    );

  const a = anahtarla(eski.parcalar);
  const b = anahtarla(yeni.parcalar);
  const parcalar: ParcaDegisim[] = [];
  let degismeyen = 0;

  for (const [k, p] of b) {
    const o = a.get(k);
    if (!o) {
      parcalar.push({
        baslik: p.baslik,
        parcaEtiketi: p.parcaEtiketi,
        tur: "eklendi",
        sayfaSonra: p.sayfaBaslangic,
        riskSonra: p.risk,
      });
      continue;
    }
    const metin = norm(o.metin) !== norm(p.metin);
    const risk = o.risk !== p.risk;
    const sayfa = o.sayfaBaslangic !== p.sayfaBaslangic || o.sayfaBitis !== p.sayfaBitis;
    if (!metin && !risk && !sayfa) {
      degismeyen++;
      continue;
    }
    parcalar.push({
      baslik: p.baslik,
      parcaEtiketi: p.parcaEtiketi,
      tur: metin || risk ? "degisti" : "tasindi",
      sayfaOnce: o.sayfaBaslangic,
      sayfaSonra: p.sayfaBaslangic,
      riskOnce: o.risk,
      riskSonra: p.risk,
    });
    if (o.risk && !p.risk)
      kritik.push(
        `RİSK İŞARETİ KALDIRILDI: "${p.baslik}" (s. ${p.sayfaBaslangic}). Üretici teknik sorumlusu bunu özellikle onaylamalı.`,
      );
    if (!o.risk && p.risk) kritik.push(`Risk işareti eklendi: "${p.baslik}" (s. ${p.sayfaBaslangic}).`);
  }
  for (const [k, o] of a) {
    if (b.has(k)) continue;
    parcalar.push({
      baslik: o.baslik,
      parcaEtiketi: o.parcaEtiketi,
      tur: "silindi",
      sayfaOnce: o.sayfaBaslangic,
      riskOnce: o.risk,
    });
    if (o.risk)
      kritik.push(
        `RİSKLİ BÖLÜM SİLİNDİ: "${o.baslik}" (eski s. ${o.sayfaBaslangic}). Gerçekten kalktığından emin olun.`,
      );
  }

  // Uyarı cümlesi: yeni revizyonun herhangi bir bölümünde kalıyorsa (taşınmış) sorun değil; hiçbir yerde yoksa kritik.
  const yeniUyarilar = new Set(yeni.parcalar.flatMap((p) => uyariCumleleri(p.metin).map(norm)));
  const bildirilen = new Set<string>();
  for (const o of eski.parcalar) {
    for (const c of uyariCumleleri(o.metin)) {
      const n = norm(c);
      if (yeniUyarilar.has(n) || bildirilen.has(n)) continue;
      bildirilen.add(n);
      const kisa = c.length > 160 ? `${c.slice(0, 157)}…` : c;
      kritik.push(`UYARI CÜMLESİ KALDIRILDI: "${o.baslik}" (eski s. ${o.sayfaBaslangic}): "${kisa}" Yeni revizyonda yok.`);
    }
  }

  const eskiKod = new Map(eski.hataKodlari.map((c) => [c.kod, c]));
  const yeniKod = new Map(yeni.hataKodlari.map((c) => [c.kod, c]));
  const hataKodlari: KodDegisim[] = [];
  for (const [kod, c] of yeniKod) {
    const o = eskiKod.get(kod);
    if (!o) hataKodlari.push({ kod, tur: "eklendi" });
    else {
      const alanlar = kodAlanlari(o, c);
      if (alanlar.length) hataKodlari.push({ kod, tur: "degisti", alanlar });
    }
  }
  for (const kod of eskiKod.keys()) if (!yeniKod.has(kod)) hataKodlari.push({ kod, tur: "silindi" });

  return {
    eski: { revizyon: eski.kilavuz.revizyon, dil: eski.kilavuz.dil },
    yeni: { revizyon: yeni.kilavuz.revizyon, dil: yeni.kilavuz.dil },
    parcalar,
    hataKodlari,
    kritik,
    degismeyen,
  };
}

const ETIKET: Record<DegisimTuru, string> = {
  eklendi: "Eklendi",
  silindi: "Silindi",
  degisti: "Değişti",
  tasindi: "Sayfası değişti",
};

export function farkMarkdown(f: Fark): string {
  const sayi = (t: DegisimTuru) => f.parcalar.filter((p) => p.tur === t).length;
  const satir: string[] = [
    `# Revizyon farkı: ${f.eski.revizyon} → ${f.yeni.revizyon} (${f.yeni.dil})`,
    "",
    `Bölüm: ${sayi("eklendi")} eklendi, ${sayi("silindi")} silindi, ${sayi("degisti")} değişti, ${sayi("tasindi")} yalnızca sayfası değişti, ${f.degismeyen} aynı. Hata kodu: ${f.hataKodlari.length} değişiklik.`,
    "",
  ];
  if (f.kritik.length) {
    satir.push("## Onaydan önce mutlaka bakın", "", ...f.kritik.map((k) => `- **${k}**`), "");
  } else {
    satir.push("Kritik (emniyet) değişikliği yok.", "");
  }
  if (f.parcalar.length) {
    satir.push("## Bölümler", "", "| Durum | Bölüm | Sayfa | Risk |", "| --- | --- | --- | --- |");
    for (const p of f.parcalar) {
      const sayfa =
        p.sayfaOnce !== undefined && p.sayfaSonra !== undefined && p.sayfaOnce !== p.sayfaSonra
          ? `${p.sayfaOnce} → ${p.sayfaSonra}`
          : String(p.sayfaSonra ?? p.sayfaOnce ?? "");
      const risk =
        p.riskOnce !== undefined && p.riskSonra !== undefined && p.riskOnce !== p.riskSonra
          ? `${p.riskOnce ? "var" : "yok"} → ${p.riskSonra ? "var" : "yok"}`
          : (p.riskSonra ?? p.riskOnce)
            ? "var"
            : "yok";
      satir.push(`| ${ETIKET[p.tur]} | ${p.baslik.replace(/\|/g, "\\|")} | ${sayfa} | ${risk} |`);
    }
    satir.push("");
  }
  if (f.hataKodlari.length) {
    satir.push(
      "## Hata kodları",
      "",
      ...f.hataKodlari.map((k) => `- ${k.kod}: ${k.tur === "degisti" ? `değişti (${k.alanlar?.join(", ")})` : k.tur}`),
      "",
    );
  }
  return satir.join("\n");
}
