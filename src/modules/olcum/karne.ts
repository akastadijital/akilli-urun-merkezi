// Sahip: A. Yönetim özet karnesi: şirket sahibine giden tek sayfa (dört alan + öncelikli işler). Saf fonksiyon: rapor ve uyum
// denetimi dışarıdan gelir. Yalnızca ölçülen sayı yazılır; tahmin (kazanılan saat, düşen maliyet) yazılmaz.
import type { UyumGirdisi, UyumKodu } from "@/lib/uyum/denetim";
import { uyumDenetle } from "@/lib/uyum/denetim";
import { dilAdi } from "@/lib/uyum/diller";
import type { Rapor } from "./rapor";

export type KarneDurumu = "iyi" | "dikkat" | "eksik" | "veri-yok";

export interface KarneAlani {
  kod: "kullanim" | "destek" | "satis" | "uyum";
  ad: string;
  durum: KarneDurumu;
  sayi: string;
  sayiAdi: string;
  aciklama: string;
  /** Önceki dönemin aynı sayısı; uyum bugünkü durumdur, öncekisi yoktur. */
  onceki: string | null;
}

export interface Karne {
  ozet: string;
  alanlar: KarneAlani[];
  /** En çok EN_COK_IS öncelikli iş, en önemlisi başta; yoksa boş. */
  isler: string[];
  /** Listeye sığmayan iş sayısı: sessizce atılmaz, yazılır. */
  kalanIs: number;
}

/** Soruların en az bu kadarı kılavuzdan cevaplandıysa saha desteği "iyi". Karnede yazılıdır. */
export const IYI_CEVAP_ORANI = 80;
/** Dil önerisi için bir ülkeden en az bu kadar ziyaret. */
const DIL_ONERI_ESIGI = 5;
const EN_COK_IS = 4;

/** Ülke genelinde tek resmî dili olan AB ülkeleri: kılavuzun hangi dilde olması gerektiği tartışmasız. Çok dilliler (BE, FI, LU, IE, MT, CY) yok. */
const AB_DILI: Record<string, string> = {
  AT: "de", BG: "bg", CZ: "cs", DE: "de", DK: "da", EE: "et", ES: "es", FR: "fr", GR: "el", HR: "hr", HU: "hu",
  IT: "it", LT: "lt", LV: "lv", NL: "nl", PL: "pl", PT: "pt", RO: "ro", SE: "sv", SI: "sl", SK: "sk",
};

const fmt = new Intl.NumberFormat("tr-TR");
const yuzde = (pay: number, payda: number) => Math.round((pay / payda) * 100);

export const ulkeAdi = (kod: string): string => {
  if (!/^[A-Z]{2}$/.test(kod)) return "Bilinmeyen ülke";
  try {
    return new Intl.DisplayNames(["tr"], { type: "region" }).of(kod) ?? kod;
  } catch {
    return kod;
  }
};

const cevapOrani = (s: { soru: number; kaynakli: number }) => (s.soru > 0 ? `%${fmt.format(yuzde(s.kaynakli, s.soru))}` : "—");

function kullanim(r: Rapor): KarneAlani {
  const bilinen = r.ulkeler.filter((u) => u.ulke !== "??");
  const toplam = r.ulkeler.reduce((t, u) => t + u.oturum, 0);
  const parcalar = [
    bilinen[0] && `${fmt.format(bilinen.length)} ülkeden; en çok ${ulkeAdi(bilinen[0].ulke)} (%${fmt.format(yuzde(bilinen[0].oturum, toplam))}).`,
    r.bolumler?.bolumler[0] && `En çok okunan bölüm: ${r.bolumler.bolumler[0].bolum ?? "Arıza kodları"} (${r.bolumler.bolumler[0].model}).`,
  ].filter(Boolean);
  return {
    kod: "kullanim",
    ad: "Kullanım",
    durum: r.toplam.acilis > 0 ? "iyi" : "dikkat",
    sayi: fmt.format(r.toplam.acilis),
    sayiAdi: "ürün sayfası ziyareti",
    aciklama: r.toplam.acilis > 0 ? parcalar.join(" ") : "Bu dönemde hiçbir ürün sayfası açılmadı.",
    onceki: r.onceki ? fmt.format(r.onceki.toplam.acilis) : null,
  };
}

function destek(r: Rapor): KarneAlani {
  const s = r.sohbet;
  const konu = r.konular[0];
  return {
    kod: "destek",
    ad: "Saha desteği",
    durum: s.soru === 0 ? "veri-yok" : yuzde(s.kaynakli, s.soru) >= IYI_CEVAP_ORANI ? "iyi" : "dikkat",
    sayi: cevapOrani(s),
    sayiAdi: "soru kılavuzdan cevaplandı",
    aciklama:
      s.soru === 0
        ? "Bu dönemde asistana soru sorulmadı."
        : `${fmt.format(s.soru)} sorudan ${fmt.format(s.kaynakli)} tanesi sayfa numarasıyla cevaplandı, ${fmt.format(s.aktarim)} tanesi servisinize aktarıldı.` +
          (konu ? ` En sık konu: ${konu.konu} (${fmt.format(konu.soru)} soru).` : ""),
    onceki: r.onceki ? cevapOrani(r.onceki.sohbet) : null,
  };
}

function satis(r: Rapor): KarneAlani {
  const t = r.toplam;
  return {
    kod: "satis",
    ad: "Satış ilgisi",
    durum: t.acilis === 0 ? "veri-yok" : t.teklif > 0 ? "iyi" : "dikkat",
    sayi: fmt.format(t.teklif),
    sayiAdi: "ziyarette teklif ya da yedek parça istendi",
    aciklama: `3D model ${fmt.format(t.goruntu_3d)} ziyarette açıldı, ${fmt.format(t.ar)} ziyarette makineyi yerinde görme (AR) düğmesine dokunuldu.`,
    onceki: r.onceki ? fmt.format(r.onceki.toplam.teklif) : null,
  };
}

function uyum(denetimler: ReturnType<typeof denetle> | null, kilavuzsuz: number): KarneAlani {
  const ortak = { kod: "uyum" as const, ad: "Kılavuz uyumu (2023/1230)", sayiAdi: "ürün eksiksiz (bugün)", onceki: null };
  if (!denetimler) return { ...ortak, durum: "veri-yok", sayi: "—", aciklama: "Uyum denetimi okunamadı." };
  const ek = kilavuzsuz > 0 ? ` ${fmt.format(kilavuzsuz)} ürünün kılavuzu bizde değil, denetlenmedi.` : "";
  if (denetimler.length === 0 && kilavuzsuz > 0) return { ...ortak, durum: "veri-yok", sayi: "—", aciklama: ek.trim() };
  if (denetimler.length === 0) return { ...ortak, durum: "eksik", sayi: "0", aciklama: "Yayında ürün yok." };
  const say = (d: string) => denetimler.filter((x) => x.sonuc.genel === d).length;
  const eksik = say("eksik");
  const uyari = say("uyari");
  return {
    ...ortak,
    durum: eksik > 0 ? "eksik" : uyari + kilavuzsuz > 0 ? "dikkat" : "iyi",
    sayi: `${fmt.format(say("tamam"))} / ${fmt.format(denetimler.length)}`,
    aciklama:
      (eksik + uyari === 0
        ? "Denetlenen bütün ürünlerde maddeler tamam."
        : [eksik > 0 && `${fmt.format(eksik)} üründe eksik madde`, uyari > 0 && `${fmt.format(uyari)} üründe gözden geçirilecek madde`].filter(Boolean).join(", ") + " var.") + ek,
  };
}

const denetle = (girdiler: UyumGirdisi[]) =>
  girdiler.filter((g) => g.urun.durum === "published" && !g.kilavuzsuz).map((g) => ({ girdi: g, sonuc: uyumDenetle(g) }));

/** Uyum maddesinin başlığı olması gereken durumu söyler ("üretici tarafından onaylı"); iş listesinde yapılacak iş yazılır. */
const UYUM_ISI: Record<UyumKodu, string> = {
  kimlik: "Model, seri aralığı ve revizyon tamamlanmalı",
  onay: "Kılavuzun üretici onayı ya da onayın kanıtı tamamlanmalı",
  indirme: "Üreticinin kılavuz PDF'i eklenmeli",
  dil: "Satış yapılan ülkelerin dilleri tamamlanmalı",
  erisim: "Ürün ve kılavuzu yayına alınmalı",
  basili: "Basılı kopya için servis e-postası ya da WhatsApp eklenmeli",
  guvenlik: "Güvenlik bölümleri gözden geçirilmeli",
  beyan: "AB uygunluk beyanı denetlenmeli",
  servis: "Servis iletişimi eklenmeli",
};

/** Aynı eksik (örn. firmanın servis e-postası yok) her üründe tekrar etmesin: modeller tek satırda toplanır. */
function uyumIsleri(denetimler: ReturnType<typeof denetle>, durum: "eksik" | "uyari"): string[] {
  const grup = new Map<string, string[]>();
  for (const { girdi, sonuc } of denetimler)
    for (const m of sonuc.maddeler) if (m.durum === durum) {
        const madde = `${UYUM_ISI[m.kod]}. ${m.aciklama}`;
        grup.set(madde, [...(grup.get(madde) ?? []), girdi.urun.model]);
      }
  return [...grup].map(([madde, modeller]) => `${modeller.join(", ")} · ${madde}`);
}

/** Aktarılan sorunun konu özetinden iş (src/lib/ai/answer.ts handoffTopic ve sabit konular). Tanınmayan konu iş üretmez. */
function konuIsi({ konu, soru }: { konu: string; soru: number }): string | null {
  const n = fmt.format(soru);
  if (konu === "emniyet donanımını devre dışı bırakma isteği")
    return `Sahadan ${n} kez emniyet donanımını devre dışı bırakma isteği geldi; asistan reddetti. Müşterilerinizi ve servis ekibinizi uyarın.`;
  if (konu === "elektrik bağlantısını kendisi değiştirme isteği")
    return `Sahadan ${n} kez elektrik bağlantısını kendisi değiştirme isteği geldi; asistan reddetti. Müşterilerinizi ve servis ekibinizi uyarın.`;
  if (konu === "fiyat / yedek parça talebi") return `Asistana ${n} fiyat ya da yedek parça sorusu geldi ve servise aktarıldı. Satış ekibiniz takip etsin.`;
  const [, tur, deger] = /^(kılavuzda olmayan kod|kod|parça|yakın bölüm): (.+)$/.exec(konu) ?? [];
  if (tur === "kılavuzda olmayan kod") return `Kılavuzda olmayan ${deger} kodu ${n} kez soruldu. Kılavuza eklenmesi önerilir.`;
  if (!tur) return null;
  const nerede = tur === "kod" ? `${deger.toUpperCase()} koduyla` : tur === "parça" ? `"${deger.replaceAll("_", " ")}" parçasıyla` : `"${deger}" bölümüyle`;
  return `${nerede} ilgili ${n} soru servise aktarıldı. Kılavuza açıklama eklenmesi önerilir.`;
}

function dilIsi(r: Rapor): string | null {
  const diller = new Set(r.kilavuzlar.filter((k) => k.durum === "published").map((k) => k.dil));
  if (diller.size === 0) return null; // kılavuz hiç yok: uyum maddesi zaten söyler
  const u = r.ulkeler.find((x) => x.oturum >= DIL_ONERI_ESIGI && AB_DILI[x.ulke] && !diller.has(AB_DILI[x.ulke]));
  if (!u) return null;
  const dil = dilAdi(AB_DILI[u.ulke]);
  return `${ulkeAdi(u.ulke)}: ${fmt.format(u.oturum)} ziyaret var, ${dil} kılavuz yok. Makine bu ülkeye satılıyorsa kılavuzun ${dil} olması gerekir.`;
}

/** Dönem en az iki hafta sürdüyse, yayında olup hiç açılmayan ürünler. */
function acilmayanIsi(r: Rapor): string | null {
  if ((Date.parse(r.donem.bit) - Date.parse(r.donem.bas)) / 86_400_000 < 14) return null;
  const yayinda = new Set(r.kilavuzlar.filter((k) => k.durum === "published").map((k) => k.urun));
  const bos = r.urunler.filter((u) => u.acilis === 0 && yayinda.has(u.slug)).map((u) => u.model);
  return bos.length > 0 ? `Bu dönemde hiç açılmayan ürün sayfası: ${bos.join(", ")}. QR etiketinin makineye takıldığını denetleyin.` : null;
}

export function karneKur(r: Rapor, uyumGirdileri: UyumGirdisi[] | null): Karne {
  const denetimler = uyumGirdileri && denetle(uyumGirdileri);
  const konular = r.aktarim_konulari.map(konuIsi).filter((x): x is string => x !== null);
  const emniyet = konular.filter((k) => k.startsWith("Sahadan "));
  const isler = [
    ...emniyet,
    ...(denetimler ? uyumIsleri(denetimler, "eksik") : []),
    dilIsi(r),
    ...konular.filter((k) => !emniyet.includes(k)),
    acilmayanIsi(r),
    ...(denetimler ? uyumIsleri(denetimler, "uyari") : []),
  ].filter((x): x is string => Boolean(x));
  return {
    ozet:
      r.toplam.acilis === 0
        ? "Bu dönemde ürün sayfalarınız açılmadı."
        : `Ürün sayfalarınız ${fmt.format(r.toplam.acilis)} kez ziyaret edildi, asistan ${fmt.format(r.sohbet.kaynakli)} soruyu kılavuzdan cevapladı, ${fmt.format(r.toplam.teklif)} ziyarette teklif ya da yedek parça istendi.`,
    alanlar: [kullanim(r), destek(r), satis(r), uyum(denetimler, uyumGirdileri?.filter((g) => g.kilavuzsuz && g.urun.durum === "published").length ?? 0)],
    isler: isler.slice(0, EN_COK_IS),
    kalanIs: Math.max(0, isler.length - EN_COK_IS),
  };
}
