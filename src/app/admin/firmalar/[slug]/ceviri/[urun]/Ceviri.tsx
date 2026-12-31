"use client";
// Panel "Kılavuz çevirisi" formları: ilerleme (parça parça çeviri), bölüm düzeltme, PDF + taslak, üretici onayı.
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, startTransition, type FormEvent } from "react";
import { yon } from "@/lib/i18n";
import type { Metinler } from "@/modules/ceviri/oge";
import { onaylayanMetni } from "@/modules/kurulum/onay";
import { KanitAlanlari, PanelKapali } from "@/app/admin/kurulum/_bilesen/KanitAlanlari";
import type { IstekOzeti } from "@/modules/onay/deposu";
import { panelEngeli } from "@/modules/onay/engel";
import { Alan, alanAria, ANA_DUGME, DOSYA, GenelHata, GIRDI, IKINCIL_DUGME, useFormGonder } from "../../../../kurulum/_bilesen/alanlar";
import { BOS_DURUM } from "../../../../kurulum/_bilesen/durum";
import { masaustu } from "../../../../_panel/masaustu";
import { MUREKKEP, SOLUK, VURGU } from "../../../../_panel/stil";
import { ceviriIlerlet, ceviriOnayBaglantisi, ceviriYayinla, ogeKaydet, taslakHazirla, yenidenCevir, type CeviriAdresi } from "./eylemler";

const HATA = "text-sm text-[#b3261e] dark:text-[#f2b8b5]";

function Gizli({ a }: { a: CeviriAdresi }) {
  return (["firma", "urun", "kaynak", "dil"] as const).map((k) => <input key={k} type="hidden" name={k} value={a[k]} />);
}

/** Kalan bitene kadar ceviriIlerlet'i çağırır; sayfa kapanırsa ya da durdurulursa yapılan iş kayıtlı kalır. */
export function Ilerleme({ adres, toplam, hazir, kontrol }: { adres: CeviriAdresi; toplam: number; hazir: number; kontrol: number }) {
  const router = useRouter();
  const [sayi, setSayi] = useState<{ hazir: number; kontrol: number } | null>(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [hata, setHata] = useState("");
  const dur = useRef(false);
  useEffect(() => () => void (dur.current = true), []);

  async function calistir(oncesi?: () => ReturnType<typeof yenidenCevir>) {
    dur.current = false;
    setCalisiyor(true);
    setHata("");
    try {
      const o = await oncesi?.();
      if (o && !o.tamam) return setHata(o.neden);
      while (!dur.current) {
        const r = await ceviriIlerlet(adres);
        if (!r.tamam) return setHata(r.neden);
        setSayi({ hazir: r.hazir, kontrol: r.kontrol });
        if (r.kalan === 0) return;
      }
    } catch {
      setHata("Bağlantı koptu. Yapılan bölümler kayıtlı; yeniden deneyin.");
    } finally {
      setCalisiyor(false);
      setSayi(null);
      router.refresh();
    }
  }

  const s = sayi ?? { hazir, kontrol };
  const biten = s.hazir + s.kontrol;
  const kalan = toplam - biten;
  return (
    <div className="mt-3 flex flex-col gap-4">
      <p role="status" className={`text-[15px] ${MUREKKEP}`}>
        {toplam} bölüm ve hata kodundan {biten} tanesi çevrildi
        {s.kontrol > 0 && `, ${s.kontrol} tanesi kontrol bekliyor`}
        {calisiyor && ". Çeviri sürüyor…"}
      </p>
      <progress aria-label="Çeviri ilerlemesi" value={biten} max={Math.max(1, toplam)} className="h-2 w-full accent-[#2b5a86]" />
      {hata && (
        <p role="alert" className={HATA}>
          {hata}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {calisiyor ? (
          <button type="button" onClick={() => (dur.current = true)} className={IKINCIL_DUGME}>
            Durdur
          </button>
        ) : (
          <>
            {kalan > 0 && (
              <button type="button" onClick={() => void calistir()} className={ANA_DUGME}>
                {biten === 0 ? "Çeviriyi başlat" : "Kaldığı yerden sürdür"}
              </button>
            )}
            {kontrol > 0 && (
              <button type="button" onClick={() => void calistir(() => yenidenCevir(adres, null))} className={IKINCIL_DUGME}>
                Kontrol bekleyenleri yeniden çevir
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const ALAN_ADI = { baslik: "Başlık", metin: "Metin", neden: "Olası neden", cozum: "Çözüm" } as const;
type AlanAdi = keyof typeof ALAN_ADI;

export function OgeFormu({
  adres,
  oge,
  kusurlar,
}: {
  adres: CeviriAdresi;
  oge: { id: string; ad: string; sayfa: number | null; risk: boolean; kaynak: Metinler; ceviri: Metinler; insan: boolean };
  kusurlar: { kaynak: string; ceviri: string; neden: string }[];
}) {
  const router = useRouter();
  const [m, setM] = useState<Metinler>(oge.ceviri);
  // Bölüm yeniden çevrilince (ya da sunucu metni sadeleştirince) alanlar yeni metni gösterir.
  const gelen = JSON.stringify(oge.ceviri);
  const [onceki, setOnceki] = useState(gelen);
  if (gelen !== onceki) {
    setOnceki(gelen);
    setM(oge.ceviri);
  }
  const [bekliyor, setBekliyor] = useState<"" | "kaydet" | "cevir">("");
  const [sonuc, setSonuc] = useState<{ metin: string; kusurlar: string[]; tamam: boolean } | null>(null);
  const alanlar = (Object.keys(ALAN_ADI) as AlanAdi[]).filter((k) => oge.kaynak[k]);

  async function yap(is: "kaydet" | "cevir", f: () => Promise<{ tamam: boolean; neden?: string; kusurlar?: string[] }>) {
    setBekliyor(is);
    setSonuc(null);
    try {
      const r = await f();
      setSonuc(r.tamam ? { metin: is === "kaydet" ? "Kaydedildi." : "Yeniden çevrildi.", kusurlar: [], tamam: true } : { metin: r.neden ?? "", kusurlar: r.kusurlar ?? [], tamam: false });
      if (r.tamam) router.refresh();
    } catch {
      setSonuc({ metin: "Kaydedilemedi; bağlantıyı denetleyin.", kusurlar: [], tamam: false });
    } finally {
      setBekliyor("");
    }
  }
  const kaydet = (yineDe: boolean) => yap("kaydet", () => ogeKaydet(adres, oge.id, m, yineDe));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className={`text-[15px] font-semibold break-words ${MUREKKEP}`}>
        {oge.ad} <span className={`font-normal ${SOLUK}`}>{oge.sayfa ? `s. ${oge.sayfa}` : ""}</span>
        {oge.risk && <span className="ml-2 text-xs font-medium text-[#b3261e] dark:text-[#f2b8b5]">riskli</span>}
      </p>
      {kusurlar.length > 0 && (
        <ul className="flex flex-col gap-3">
          {kusurlar.map((k, i) => (
            <li key={i} className="rounded-lg border-l-[3px] border-[#c99a1e] bg-[#fbf6e9] px-4 py-3 text-sm text-[#4a3a0a] dark:border-[#b38a24] dark:bg-[#252012] dark:text-[#eedfb4]">
              <p className="font-semibold">{k.neden}</p>
              <p lang={adres.kaynak} className="mt-1 break-words">
                {k.kaynak}
              </p>
              {k.ceviri && (
                <p lang={adres.dil} dir={yon(adres.dil)} className="mt-1 break-words">
                  {k.ceviri}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {alanlar.map((k) => {
        const id = `${k}-${oge.id}`;
        return (
          <div key={k} className="grid min-w-0 gap-3 lg:grid-cols-2">
            <div className="min-w-0">
              <p className={`text-sm font-medium ${SOLUK}`}>Kaynak: {ALAN_ADI[k].toLocaleLowerCase("tr")}</p>
              <p lang={adres.kaynak} className={`mt-1.5 text-[15px] leading-relaxed break-words whitespace-pre-line ${MUREKKEP}`}>
                {oge.kaynak[k]}
              </p>
            </div>
            <div className="min-w-0">
              <label htmlFor={id} className={`text-sm font-medium ${MUREKKEP}`}>
                Çeviri: {ALAN_ADI[k].toLocaleLowerCase("tr")}
              </label>
              <textarea
                id={id}
                lang={adres.dil}
                dir={yon(adres.dil)}
                rows={k === "baslik" ? 2 : Math.min(14, 2 + Math.ceil((oge.kaynak[k]?.length ?? 0) / 55))}
                value={m[k] ?? ""}
                onChange={(e) => {
                  setM({ ...m, [k]: e.target.value });
                  // Uyarı eski metin içindi: "yine de kaydet" değişen metni denetimsiz geçirmesin.
                  setSonuc(null);
                }}
                className={`mt-1.5 leading-relaxed ${GIRDI}`}
              />
            </div>
          </div>
        );
      })}
      {sonuc && (
        <div role={sonuc.tamam ? "status" : "alert"} className={sonuc.tamam ? `text-sm ${SOLUK}` : HATA}>
          {sonuc.metin}
          {sonuc.kusurlar.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {sonuc.kusurlar.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={bekliyor !== ""} onClick={() => void kaydet(false)} className={ANA_DUGME}>
          {bekliyor === "kaydet" ? "Kaydediliyor…" : kusurlar.length > 0 && !oge.insan ? "Kaydet ve kabul et" : "Kaydet"}
        </button>
        {sonuc && sonuc.kusurlar.length > 0 && (
          <button type="button" disabled={bekliyor !== ""} onClick={() => void kaydet(true)} className={IKINCIL_DUGME}>
            Farkı gördüm, yine de kaydet
          </button>
        )}
        <button
          type="button"
          disabled={bekliyor !== ""}
          onClick={() =>
            void yap("cevir", async () => {
              const s = await yenidenCevir(adres, oge.id);
              return s.tamam ? ceviriIlerlet(adres) : s;
            })
          }
          className={IKINCIL_DUGME}
        >
          {bekliyor === "cevir" ? "Çevriliyor…" : "Yeniden çevir"}
        </button>
      </div>
    </div>
  );
}

export function PdfFormu({ adres, revizyon, taslak, eski }: { adres: CeviriAdresi; revizyon: string; taslak: boolean; eski: boolean }) {
  const [durum, gonder, bekliyor] = useActionState(taslakHazirla, BOS_DURUM);
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const [hata, setHata] = useState("");
  const [uygulama, setUygulama] = useState(false);
  // Sunucu HTML'i ile ilk çizim aynı kalsın: köprü yalnızca masaüstü uygulamasında var.
  useEffect(() => startTransition(() => setUygulama(typeof masaustu()?.pdf === "function")), []);
  const baski = `/admin/firmalar/${adres.firma}/ceviri/${adres.urun}/baski?kaynak=${adres.kaynak}&dil=${adres.dil}`;

  async function otomatik(form: HTMLFormElement) {
    setHazirlaniyor(true);
    setHata("");
    try {
      const bayt = await masaustu()!.pdf!(baski);
      const fd = new FormData(form);
      const ad = `${adres.urun}-${adres.dil}-${revizyon.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;
      fd.set("pdf", new File([bayt], ad, { type: "application/pdf" }));
      startTransition(() => gonder(fd));
    } catch {
      setHata("PDF hazırlanamadı. Sayfayı yenileyip yeniden deneyin.");
    } finally {
      setHazirlaniyor(false);
    }
  }
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (uygulama) void otomatik(form);
    else startTransition(() => gonder(new FormData(form)));
  };
  const mesgul = bekliyor || hazirlaniyor;
  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 flex max-w-xl flex-col gap-4">
      <Gizli a={adres} />
      {eski && (
        <p role="status" className={HATA}>
          Çeviri taslaktan sonra değişti. Onaya göndermeden önce taslağı yeniden hazırlayın; önceki onay bağlantısı geçersiz olur.
        </p>
      )}
      {taslak && !eski && <p className={`text-[15px] ${MUREKKEP}`}>Taslak hazır: {revizyon}. Onay bekliyor.</p>}
      <GenelHata durum={durum} />
      {hata && (
        <p role="alert" className={HATA}>
          {hata}
        </p>
      )}
      <p className={`text-sm ${SOLUK}`}>
        <a href={baski} target="_blank" rel="noopener" className={`underline underline-offset-4 ${VURGU}`}>
          Yazdırılabilir çeviriyi aç
        </a>
        {!uygulama && ". Açılan sayfayı tarayıcının yazdır penceresinden PDF olarak kaydedip buraya yükleyin. Masaüstü uygulaması bunu kendisi yapar."}
      </p>
      {!uygulama && (
        <Alan ad="pdf" etiket="Çevirinin PDF'i" hata={durum.hatalar.pdf}>
          <input type="file" accept="application/pdf" {...alanAria("pdf", durum.hatalar.pdf)} className={DOSYA} />
        </Alan>
      )}
      {uygulama && durum.hatalar.pdf && <p className={HATA}>{durum.hatalar.pdf}</p>}
      <div>
        <button type="submit" disabled={mesgul} className={taslak && !eski ? `${IKINCIL_DUGME} border` : ANA_DUGME}>
          {mesgul ? "Hazırlanıyor…" : taslak ? "Taslağı yeniden hazırla" : "PDF'i ve taslağı hazırla"}
        </button>
      </div>
    </form>
  );
}

const ISTEK: Record<string, string> = {
  open: "onay bekleniyor",
  approved: "onaylandı",
  rejected: "değişiklik istendi",
  revoked: "iptal edildi",
  suresi_doldu: "süresi doldu",
};

export function OnayBolumu({
  adres,
  revizyon,
  ortam,
  istek,
  siteVar,
}: {
  adres: CeviriAdresi;
  revizyon: string;
  ortam: "TEST" | "CANLI" | "GELİŞTİRME";
  istek: IstekOzeti | null;
  siteVar: boolean;
}) {
  const b = useFormGonder(ceviriOnayBaglantisi);
  const y = useFormGonder(ceviriYayinla);
  const [ad, setAd] = useState("");
  const [unvan, setUnvan] = useState("");
  const engel = istek && panelEngeli(istek);
  return (
    <div className="mt-8 flex max-w-xl flex-col gap-8">
      <form onSubmit={b.onSubmit} noValidate className="flex flex-col gap-3">
        <Gizli a={adres} />
        <h3 className={`text-[15px] font-semibold ${MUREKKEP}`}>Üreticiye onay bağlantısı</h3>
        <p className={`text-sm ${SOLUK}`}>Yetkili, {revizyon} çevirisini özgün metniyle yan yana okur ve onaylar. Onayda çeviri kendiliğinden yayınlanır. Bağlantı 14 gün geçerlidir.</p>
        {istek && istek.durum !== "yok" && (
          <p role="status" className={`text-sm ${MUREKKEP}`}>
            Son bağlantı: {ISTEK[istek.durum] ?? istek.durum}
            {istek.not ? `, not: "${istek.not}"` : ""}
          </p>
        )}
        <GenelHata durum={b.durum} />
        {b.durum.baglanti && (
          <div>
            <label htmlFor="ceviri-baglantisi" className={`text-sm font-medium ${MUREKKEP}`}>
              Bağlantı (yalnızca şimdi gösterilir)
            </label>
            <input id="ceviri-baglantisi" readOnly value={b.durum.baglanti} onFocus={(e) => e.currentTarget.select()} className={`mt-1.5 ${GIRDI}`} />
            {!siteVar && <p className={`mt-1.5 text-sm ${SOLUK}`}>SITE_URL tanımlı değil: göndermeden önce sitenin adresini başına ekleyin.</p>}
          </div>
        )}
        <div>
          <button type="submit" disabled={b.bekliyor} className={ANA_DUGME}>
            {b.bekliyor ? "Oluşturuluyor…" : istek && istek.durum !== "yok" ? "Yeni bağlantı oluştur (eskisi iptal olur)" : "Bağlantı oluştur"}
          </button>
        </div>
      </form>
      {engel ? <PanelKapali engel={engel} /> : <form onSubmit={y.onSubmit} noValidate className="flex flex-col gap-4">
        <Gizli a={adres} />
        <h3 className={`text-[15px] font-semibold ${MUREKKEP}`}>Ya da onayı burada kaydedin</h3>
        <GenelHata durum={y.durum} />
        <Alan ad="ad" etiket="Onaylayanın adı soyadı" hata={y.durum.hatalar.ad}>
          <input {...alanAria("ad", y.durum.hatalar.ad)} value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="off" className={GIRDI} />
        </Alan>
        <Alan ad="unvan" etiket="Unvanı" hata={y.durum.hatalar.unvan}>
          <input {...alanAria("unvan", y.durum.hatalar.unvan)} value={unvan} onChange={(e) => setUnvan(e.target.value)} autoComplete="off" className={GIRDI} />
        </Alan>
        <KanitAlanlari hatalar={y.durum.hatalar} />
        <p className={`text-sm break-words ${SOLUK}`}>Onay kaydı: {onaylayanMetni(ortam, ad.trim() || "Ad Soyad", unvan.trim() || "Unvan")}</p>
        <div>
          <button type="submit" disabled={y.bekliyor} className={ANA_DUGME}>
            {y.bekliyor ? "Yayınlanıyor…" : "Yayınla"}
          </button>
        </div>
      </form>}
    </div>
  );
}
