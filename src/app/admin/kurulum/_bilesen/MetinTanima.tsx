"use client";
// Sahip: A. Sihirbaz adım 3: taranmış kılavuzun metnini tanır ve satır satır denetletir. Her satırın taranmış görüntüsü metninin
// üstündedir. Bütün sayfalar karşılaştırılıp işaretlenmeden metin kullanılmaz: motorun emin olduğu yanlış sayılar olabiliyor.
import { useEffect, useRef, useState } from "react";
import { metinKatmaniEkle } from "@/lib/manual/metin-katmani";
import { PDF_KUCULTME, PDF_SINIRI } from "@/modules/kurulum/sinir";
import { isaret, type TaninanSatir } from "@/modules/kurulum/tanima";
import { CIZGI, MUREKKEP, SOLUK, YUZEY } from "../../_panel/stil";
import { ANA_DUGME, GIRDI, IKINCIL_DUGME } from "./alanlar";
import { katmanYap, metinTamMi, sayfalariTani, type TaninanSayfa } from "./tanima-motoru";

type Denetim = { metinler: string[]; ek: string; tamam: boolean };
type Kayit = Record<number, Denetim>;

const ANAHTAR = "metin-tanima:";
/** Yarım kalan denetim bu bilgisayarda saklanır; aynı PDF yeniden seçilince sürer. */
async function kayitAnahtari(dosya: Blob, dil: string) {
  const o = new Uint8Array(await crypto.subtle.digest("SHA-256", await dosya.arrayBuffer()));
  return `${ANAHTAR}${dil}:${[...o.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
function kayitOku(anahtar: string): Kayit {
  try {
    return JSON.parse(localStorage.getItem(anahtar) ?? "{}") as Kayit;
  } catch {
    return {};
  }
}

/** Başka kılavuzların yarım denetimi silinmez: yer yoksa kullanıcıya söylenir. */
function kayitYaz(anahtar: string, deger: string): boolean {
  try {
    localStorage.setItem(anahtar, deger);
    return true;
  } catch {
    return false;
  }
}

function Kirpik({ s, l }: { s: TaninanSayfa; l: TaninanSatir }) {
  const p = Math.round(l.boy * 0.4);
  const x = Math.max(0, l.x0 - p);
  const y = Math.max(0, l.y0 - p);
  const en = Math.min(s.en, l.x1 + p) - x;
  const boy = Math.min(s.boy, l.y1 + p) - y;
  return (
    <div
      aria-hidden
      className="rounded-sm bg-white"
      style={{
        width: "100%",
        maxWidth: en * 0.5,
        aspectRatio: `${en} / ${boy}`,
        backgroundImage: `url(${s.resim})`,
        backgroundSize: `${(100 * s.en) / en}% ${(100 * s.boy) / boy}%`,
        backgroundPosition: `${s.en > en ? (100 * x) / (s.en - en) : 0}% ${s.boy > boy ? (100 * y) / (s.boy - boy) : 0}%`,
      }}
    />
  );
}

function Sayfa({ s, d, degis }: { s: TaninanSayfa; d: Denetim; degis: (d: Denetim) => void }) {
  return (
    <div>
      <details open>
        <summary className={`cursor-pointer text-sm ${MUREKKEP}`}>Sayfanın tamamı (çerçevesiz yazı varsa okunmamıştır)</summary>
        <div className={`relative mt-2 border ${CIZGI}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- bu bilgisayardaki blob */}
          <img src={s.resim} alt={`Taranmış sayfa ${s.sayfa}`} className="block w-full" />
          {s.satirlar.map((l, i) => (
            <span
              key={i}
              aria-hidden
              className="absolute border border-[#2b5a86] bg-[#2b5a86]/10"
              style={{
                left: `${(100 * l.x0) / s.en}%`,
                top: `${(100 * l.y0) / s.boy}%`,
                width: `${(100 * (l.x1 - l.x0)) / s.en}%`,
                height: `${(100 * (l.y1 - l.y0)) / s.boy}%`,
              }}
            />
          ))}
        </div>
      </details>
      <ol className="mt-4 space-y-4">
        {s.satirlar.map((l, i) => {
          const im = isaret({ metin: d.metinler[i], guven: l.guven });
          return (
            <li key={i} className={im ? "border-l-[3px] border-[#f0b429] pl-3" : "pl-[15px]"}>
              <Kirpik s={s} l={l} />
              <textarea
                rows={1}
                aria-label={`Sayfa ${s.sayfa}, satır ${i + 1}`}
                value={d.metinler[i]}
                onChange={(e) => degis({ ...d, metinler: d.metinler.map((m, j) => (j === i ? e.target.value.replace(/\s*\n\s*/g, " ") : m)) })}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                className={`mt-1 field-sizing-content resize-none ${GIRDI}`}
              />
              {im && <p className={`mt-1 text-xs ${SOLUK}`}>{im === "belirsiz" ? "Okuma belirsiz: dikkatle karşılaştırın." : "Rakam var: tek tek karşılaştırın."}</p>}
            </li>
          );
        })}
      </ol>
      {s.satirlar.length === 0 && <p className={`mt-4 text-sm ${SOLUK}`}>Bu sayfada yazı bulunamadı. Yukarıdaki görüntü boşsa PDF&apos;i açıp sayfanın gerçekten boş olduğunu denetleyin.</p>}
      <label className={`mt-5 block text-sm font-medium ${MUREKKEP}`}>
        Okunmayan satırlar (her satıra bir tane; sayfanın sonuna eklenir). Bir uyarının ya da adımın parçasıysa buraya değil, yukarıda ait olduğu satıra ekleyin.
        <textarea value={d.ek} onChange={(e) => degis({ ...d, ek: e.target.value })} rows={3} className={`mt-1.5 font-normal ${GIRDI}`} />
      </label>
      <label className={`mt-4 flex min-h-11 items-start gap-3 text-[15px] ${MUREKKEP}`}>
        <input type="checkbox" checked={d.tamam} onChange={(e) => degis({ ...d, tamam: e.target.checked })} className="mt-1 size-5 shrink-0" />
        Sayfa {s.sayfa}: her satırı görüntüsüyle karşılaştırdım, eksik satır yok.
      </label>
    </div>
  );
}

export function MetinTanima({ dosya, sayfalar, dil, hazir, vazgec }: { dosya: File; sayfalar: number[]; dil: string; hazir: (pdf: File) => void; vazgec: () => void }) {
  const [okunan, setOkunan] = useState<Record<number, TaninanSayfa>>({});
  const [denetim, setDenetim] = useState<Kayit>({});
  const [sira, setSira] = useState(0);
  const [hata, setHata] = useState("");
  const [yaziyor, setYaziyor] = useState(false);
  const [saklanamadi, setSaklanamadi] = useState(false);
  const anahtar = useRef("");

  useEffect(() => {
    const iptal = new AbortController();
    const adresler: string[] = [];
    void (async () => {
      try {
        const k = await kayitAnahtari(dosya, dil);
        const eski = kayitOku(k);
        if (iptal.signal.aborted) return;
        anahtar.current = k;
        await sayfalariTani(dosya, sayfalar, dil, (s) => {
          adresler.push(s.resim);
          const e = eski[s.sayfa];
          const d = e?.metinler?.length === s.satirlar.length ? e : { metinler: s.satirlar.map((l) => l.metin), ek: "", tamam: false };
          setDenetim((o) => ({ ...o, [s.sayfa]: d }));
          setOkunan((o) => ({ ...o, [s.sayfa]: s }));
        }, iptal.signal);
      } catch {
        if (!iptal.signal.aborted) setHata("Metin tanınamadı. PDF bozuk ya da çok büyük olabilir; daha küçük parçalar hâlinde deneyin.");
      }
    })();
    return () => {
      iptal.abort();
      adresler.forEach((a) => URL.revokeObjectURL(a));
    };
  }, [dosya, sayfalar, dil]);

  const degis = (n: number, d: Denetim) => {
    const yeni = { ...denetim, [n]: d };
    setDenetim(yeni);
    // Henüz okunmamış sayfaların eski kaydı ezilmesin.
    setSaklanamadi(!kayitYaz(anahtar.current, JSON.stringify({ ...kayitOku(anahtar.current), ...yeni })));
  };

  const okundu = Object.keys(okunan).length;
  const tamam = sayfalar.filter((n) => denetim[n]?.tamam).length;
  const n = sayfalar[sira];

  async function kullan() {
    setYaziyor(true);
    setHata("");
    try {
      const katman = sayfalar.map((x) => katmanYap(okunan[x], denetim[x].metinler, denetim[x].ek));
      const pdf = await metinKatmaniEkle(new Uint8Array(await dosya.arrayBuffer()), katman);
      const sonuc = new File([pdf], dosya.name, { type: "application/pdf" });
      if (sonuc.size > PDF_SINIRI) {
        setHata(`Metin eklenince PDF 50 MB sınırını aştı. ${PDF_KUCULTME}`);
        setYaziyor(false);
        return;
      }
      if (!(await metinTamMi(sonuc, katman))) throw new Error("eksik satır");
      hazir(sonuc);
    } catch {
      setHata("Metin PDF'e yazılamadı: dosya parolalı ya da korumalı olabilir. Korumasız bir kopya seçin.");
      setYaziyor(false);
    }
  }

  return (
    <section aria-label="Metin tanıma" className={`mt-4 rounded-xl px-4 py-5 sm:px-6 ${YUZEY}`}>
      <p role="status" className={`text-sm ${MUREKKEP}`}>
        {okundu < sayfalar.length ? `Okunuyor: ${okundu}/${sayfalar.length} sayfa. ` : `${sayfalar.length} sayfa okundu. `}
        Karşılaştırılan: {tamam}/{sayfalar.length}.
      </p>
      <p className={`mt-1 text-sm ${SOLUK}`}>
        Asistan bu metinden cevap verir. İşaretli satırlara özellikle bakın; işaretsiz satırda da hata olabilir. Gereksiz satırı boş bırakın.
        Yarıda bırakırsanız aynı dosyayı yeniden seçince kaldığınız yerden sürer.
      </p>
      {saklanamadi && (
        <p role="alert" className="mt-3 text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          Bu bilgisayarda yer kalmadı: işaretleriniz yalnızca bu pencerede duruyor. Bitirip kaydetmeden sayfadan ayrılmayın.
        </p>
      )}
      {hata && (
        <p role="alert" className="mt-3 text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          {hata}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={sira === 0} onClick={() => setSira(sira - 1)} className={IKINCIL_DUGME}>
          Önceki
        </button>
        <span className={`text-sm ${MUREKKEP}`}>
          Sayfa {n} ({sira + 1}/{sayfalar.length})
        </span>
        <button type="button" disabled={sira === sayfalar.length - 1} onClick={() => setSira(sira + 1)} className={IKINCIL_DUGME}>
          Sonraki
        </button>
      </div>
      <div className="mt-3">
        {okunan[n] && denetim[n] ? <Sayfa key={n} s={okunan[n]} d={denetim[n]} degis={(d) => degis(n, d)} /> : !hata && <p className={`text-sm ${SOLUK}`}>Bu sayfa okunuyor…</p>}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" disabled={yaziyor || okundu < sayfalar.length || tamam < sayfalar.length} onClick={() => void kullan()} className={ANA_DUGME}>
          {yaziyor ? "Yazılıyor…" : "Metni kullan"}
        </button>
        <button type="button" onClick={vazgec} className={IKINCIL_DUGME}>
          Vazgeç
        </button>
      </div>
    </section>
  );
}
