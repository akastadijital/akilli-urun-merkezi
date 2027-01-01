"use client";
// Alıcının kendi fotoğrafında plaka. Fotoğrafın küçük kopyası yalnızca dokunulan yüzeyi bulmak için sunucuya gider ve orada
// saklanmaz; taş bu cihazda çizilir. Sunucu yüzeyi bulamazsa alıcı köşelerle ya da parmağıyla boyayarak kendisi gösterir.
import { useEffect, useId, useRef, useState } from "react";
import type { Resim } from "../cizim";
import type { Kose, Koseler } from "../duzelt";
import { isikOlc, kapla, type YuzeyTuru } from "../foto/kapla";
import { type FotoUyarisi, fotoUyarisi, parlaklikCikar } from "../foto/kalite";
import { buyut, kenaraOturt, koseOner } from "../foto/maske";
import { birlestir, dortgen, firca } from "../foto/maske-islem";
import { pozBul } from "../foto/poz";
import { sayiOku } from "../hesap";
import { METIN, virgul, yon } from "../metin";
import type { Dizilim, Plaka, TasDili } from "../tip";
import { oturum } from "./Olcum";
import { BIRINCIL, IKINCIL, Olcu } from "./ortak";
import { dokuAl } from "./resim";

const KENAR = 1280;
const MODEL_KENARI = 1024, MASKE = 256;
const GERI_AL = 6;
const ILK_KENAR: Record<YuzeyTuru, string> = { tezgah: "60", duvar: "60", zemin: "300" };
const TURLER = ["tezgah", "duvar", "zemin"] as const;
const ARACLAR = ["bak", "ekle", "cikar", "kose"] as const;
type Arac = (typeof ARACLAR)[number];
type Foto = { resim: Resim; isik: Float32Array; jpeg: string; uyari: FotoUyarisi | null };
type Yuz = { maske: Float32Array; kose: Koseler };
type Durum = "araniyor" | "bulunamadi" | "acilamadi" | null;

export interface FotoTeklifi {
  plaka: string;
  dizilim: Dizilim;
  enCm: number;
  boyCm: number;
}

async function fotoAc(d: Blob): Promise<Foto> {
  const b = await createImageBitmap(d, { imageOrientation: "from-image" });
  const ciz = (kenar: number) => {
    const o = Math.min(1, kenar / Math.max(b.width, b.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(b.width * o));
    c.height = Math.max(1, Math.round(b.height * o));
    const x = c.getContext("2d", { willReadFrequently: true });
    if (!x) throw new Error("canvas");
    x.imageSmoothingQuality = "high";
    x.drawImage(b, 0, 0, c.width, c.height);
    return { c, x };
  };
  try {
    const { c, x } = ciz(KENAR);
    const resim = { data: x.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
    const isik = parlaklikCikar(resim);
    const url = ciz(MODEL_KENARI).c.toDataURL("image/jpeg", 0.85);
    return { resim, isik, jpeg: url.slice(url.indexOf(",") + 1), uyari: fotoUyarisi(isik, c.width, c.height) };
  } finally {
    b.close();
  }
}

async function yuzeyBul(f: Foto, [x, y]: Kose): Promise<Float32Array | null> {
  try {
    const r = await fetch("/api/tas-yuzey", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: oturum(), jpeg: f.jpeg, x, y }),
      signal: AbortSignal.timeout(25_000),
    });
    const m = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
    if (m?.length !== MASKE * MASKE) return null;
    const { width: g, height: h } = f.resim;
    return kenaraOturt(buyut(m, MASKE, g, h), f.isik, g, h);
  } catch {
    return null;
  }
}

const ortadaki = (g: number, y: number): Koseler => [[g * 0.25, y * 0.45], [g * 0.75, y * 0.45], [g * 0.9, y * 0.75], [g * 0.1, y * 0.75]];
const DUGME = "min-h-12 min-w-0 border px-1 py-2 text-[14px] leading-tight sm:text-[15px]";
const secili = (e: boolean) => `${DUGME} ${e ? "border-white bg-white font-semibold text-(--murekkep)" : "border-white/35 text-white"}`;
const COP = "min-h-11 underline underline-offset-4 disabled:opacity-40";

export function KendiMekani({ plakalar, ilk, ilkDizilim, dil, kapat, teklif }: {
  plakalar: Plaka[]; ilk: string; ilkDizilim: Dizilim; dil: TasDili; kapat: () => void; teklif: (t: FotoTeklifi) => void;
}) {
  const t = METIN[dil], m = t.foto;
  const pencere = useRef<HTMLDialogElement>(null);
  const sonucTuvali = useRef<HTMLCanvasElement>(null);
  const fotoTuvali = useRef<HTMLCanvasElement>(null);
  const sahne = useRef<HTMLDivElement>(null);
  const parmak = useRef<{ iz: Kose[]; kose: number | null } | null>(null);
  const istek = useRef(0);
  const baslik = useId(), olcuNotu = useId();

  const [foto, setFoto] = useState<Foto | null>(null);
  const [yuz, setYuz] = useState<Yuz | null>(null);
  const [gecmis, setGecmis] = useState<(Yuz | null)[]>([]);
  const [koseElle, setKoseElle] = useState(false);
  const [durum, setDurum] = useState<Durum>(null);
  const [arac, setArac] = useState<Arac>("ekle");
  const [iz, setIz] = useState<Kose[]>([]);
  const [tur, setTur] = useState<YuzeyTuru>("tezgah");
  const [kenar, setKenar] = useState(ILK_KENAR.tezgah);
  const [olculen, setOlculen] = useState<"boy" | "en">("boy");
  const [cevrik, setCevrik] = useState(false);
  const [aciklik, setAciklik] = useState(0);
  const [perde, setPerde] = useState(0);
  const [plakaId, setPlakaId] = useState(ilk);
  const [istenen, setIstenen] = useState<Dizilim>(ilkDizilim);
  const [cizilen, setCizilen] = useState<{ anahtar: string; hata: boolean } | null>(null);

  const plaka = plakalar.find((p) => p.id === plakaId) ?? plakalar[0];
  const dizilim: Dizilim = plaka.kelebek ? istenen : "duz";
  const [G, Y] = foto ? [foto.resim.width, foto.resim.height] : [4, 3];
  const poz = yuz && pozBul(yuz.kose, G, Y);
  const kenarCm = sayiOku(kenar);
  const olcuTamam = kenarCm !== null && kenarCm >= 5 && kenarCm <= 2000;
  const cm = olcuTamam ? kenarCm : Number(ILK_KENAR[tur]);
  const boyCm = poz ? (olculen === "boy" ? cm : cm / poz.oran) : 0;
  const enCm = poz ? boyCm * poz.oran : 0;

  useEffect(() => {
    const p = pencere.current;
    if (p && !p.open) p.showModal();
  }, []);

  useEffect(() => {
    if (!foto || !fotoTuvali.current) return;
    fotoTuvali.current.width = foto.resim.width;
    fotoTuvali.current.height = foto.resim.height;
    fotoTuvali.current.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(foto.resim.data), foto.resim.width, foto.resim.height), 0, 0);
  }, [foto]);

  // Işık yalnızca maske değişince ölçülür; plaka değiştirmek beklemez.
  const maske = yuz?.maske ?? null;
  const isikKasasi = useRef<{ maske: Float32Array; isik: ReturnType<typeof isikOlc> } | null>(null);
  useEffect(() => {
    const anahtar = `${plaka.id}|${dizilim}`;
    let gecerli = true;
    const bekle = setTimeout(async () => {
      if (!foto || !maske || !poz || !boyCm) return;
      try {
        const katlar = await dokuAl(plaka.doku.buyuk, 2000);
        const x = gecerli && sonucTuvali.current?.getContext("2d");
        if (!x) return;
        if (isikKasasi.current?.maske !== maske) isikKasasi.current = { maske, isik: isikOlc(foto.resim, maske) };
        const { width, height } = foto.resim;
        const kare = x.createImageData(width, height);
        kapla(kare.data, foto.resim, maske, poz, isikKasasi.current.isik, { plaka, katlar, dizilim, enCm, boyCm, tur, cevrik, aciklik: 2 ** aciklik });
        x.canvas.width = width;
        x.canvas.height = height;
        x.putImageData(kare, 0, 0);
        setCizilen({ anahtar, hata: false });
      } catch {
        if (gecerli) setCizilen({ anahtar, hata: true });
      }
    }, 60);
    return () => {
      gecerli = false;
      clearTimeout(bekle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- poz, yuz ve ölçüden hesaplanır
  }, [foto, yuz, plaka, dizilim, enCm, boyCm, tur, cevrik, aciklik]);

  const yaz = (y: Yuz | null) => {
    setGecmis((o) => [...o.slice(-GERI_AL + 1), yuz]);
    setYuz(y);
  };
  /** Köşe elle taşınmadıysa maske değiştikçe yeniden önerilir. */
  const maskeYaz = (mk: Float32Array) => yaz({ maske: mk, kose: (koseElle && yuz?.kose) || koseOner(mk, G, Y) || yuz?.kose || ortadaki(G, Y) });

  const sec = async (d: File | undefined) => {
    if (!d) return;
    istek.current++;
    setDurum(null);
    try {
      const f = await fotoAc(d);
      setFoto(f);
      setYuz(null);
      setGecmis([]);
      setKoseElle(false);
      setArac("ekle");
      setPerde(0);
    } catch {
      setDurum("acilamadi");
    }
  };

  const nokta = (e: React.PointerEvent): Kose => {
    const r = sahne.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * G, ((e.clientY - r.top) / r.height) * Y];
  };
  const dokun = async ([x, y]: Kose, ekle: boolean) => {
    if (!foto || x < 0 || y < 0 || x > G || y > Y) return;
    const no = ++istek.current;
    setDurum("araniyor");
    const bulunan = await yuzeyBul(foto, [x / G, y / Y]);
    if (no !== istek.current) return;
    setDurum(bulunan ? null : "bulunamadi");
    if (bulunan) maskeYaz(birlestir(maske, bulunan, ekle));
  };
  const basla = (e: React.PointerEvent) => {
    if (!foto || arac === "bak" || durum === "araniyor") return;
    const n = nokta(e);
    let kose: number | null = null;
    if (arac === "kose") {
      if (!yuz) return;
      const uzak = yuz.kose.map(([x, y]) => Math.hypot(x - n[0], y - n[1]));
      kose = uzak.indexOf(Math.min(...uzak));
      setGecmis((o) => [...o.slice(-GERI_AL + 1), yuz]);
      setKoseElle(true);
    }
    parmak.current = { iz: [n], kose };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const koseTasi = (i: number, [x, y]: Kose) =>
    setYuz((o) => o && { ...o, kose: o.kose.map((k, j) => (j === i ? [Math.min(1.4 * G, Math.max(-0.4 * G, x)), Math.min(1.4 * Y, Math.max(-0.4 * Y, y))] : k)) as Koseler });
  const surukle = (e: React.PointerEvent) => {
    const p = parmak.current;
    if (!p) return;
    const n = nokta(e);
    if (p.kose !== null) return koseTasi(p.kose, n);
    const son = p.iz[p.iz.length - 1];
    if (Math.hypot(n[0] - son[0], n[1] - son[1]) < G * 0.012) return;
    p.iz.push(n);
    setIz([...p.iz]);
  };
  const bitir = () => {
    const p = parmak.current;
    parmak.current = null;
    setIz([]);
    if (!p || p.kose !== null) return;
    // Kısa dokunuş yüzeyi aratır, sürükleme boyar.
    if (p.iz.length === 1) void dokun(p.iz[0], arac === "ekle");
    else maskeYaz(firca(maske, G, Y, p.iz, FIRCA * G, arac === "ekle"));
  };
  const koselerleSec = () => {
    const kose = yuz?.kose ?? ortadaki(G, Y);
    setKoseElle(true);
    setDurum(null);
    setArac("kose");
    yaz({ maske: dortgen(kose, G, Y), kose });
  };
  const geriAl = () => {
    setYuz(gecmis[gecmis.length - 1] ?? null);
    setGecmis((o) => o.slice(0, -1));
  };
  const turSec = (x: YuzeyTuru) => {
    setTur(x);
    setKenar(ILK_KENAR[x]);
  };

  const dosya = (kamera: boolean) => (
    <label className={`${kamera ? "bg-white text-(--murekkep)" : "border border-white/50 text-white"} relative inline-flex min-h-12 cursor-pointer items-center justify-center px-5 py-3 text-center font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white`}>
      <input
        type="file"
        accept="image/*"
        {...(kamera ? { capture: "environment" as const } : {})}
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          void sec(e.target.files?.[0]);
          e.target.value = ""; // aynı fotoğraf yeniden seçilebilsin
        }}
      />
      {kamera ? m.cek : m.galeri}
    </label>
  );
  const bildirim =
    durum === "araniyor" ? m.araniyor : durum === "bulunamadi" ? m.bulunamadi : durum === "acilamadi" ? m.acilamadi : yuz && !poz ? m.koseHatasi : cizilen?.hata ? m.cizimHatasi : poz && arac !== "kose" && (poz.oran > 8 || poz.oran < 1 / 8) ? m.oranNotu : "";
  const olculenUclar: [Kose, Kose] | null = yuz && (olculen === "boy" ? [yuz.kose[0], yuz.kose[3]] : [yuz.kose[3], yuz.kose[2]]);

  return (
    <dialog
      ref={pencere}
      onClose={kapat}
      aria-labelledby={baslik}
      className="koyu m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain bg-(--islak) p-0 text-white"
      data-testid="tas-kendi-mekani"
    >
      <div lang={dil} dir={yon(dil)} className="mx-auto flex min-h-full w-full max-w-6xl flex-col lg:grid lg:grid-cols-[1.4fr_1fr] lg:content-start lg:gap-x-8 lg:px-6">
        <div className="flex items-center justify-between gap-3 px-4 py-1 lg:col-span-2 lg:px-0">
          <h2 id={baslik} className="baslik text-2xl leading-tight">
            {m.baslik}
          </h2>
          <button type="button" onClick={() => pencere.current?.close()} className="min-h-11 shrink-0 px-1 underline underline-offset-4">
            {t.kapat}
          </button>
        </div>

        {!foto ? (
          <div className="flex flex-col gap-5 px-4 py-4 lg:px-0">
            <ul className="flex list-disc flex-col gap-2 ps-5 text-lg">
              {m.ipuclari.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <div className="flex flex-col gap-3 sm:flex-row">
              {dosya(true)}
              {dosya(false)}
            </div>
            <p role="status" className="font-semibold empty:hidden">{bildirim}</p>
            <p className="text-[15px] text-(--islak-soluk)">{m.gizlilik}</p>
          </div>
        ) : (
          <>
            <div className="lg:sticky lg:top-2 lg:self-start">
              <div className="grid place-items-center overflow-hidden bg-black">
                <div
                  ref={sahne}
                  onPointerDown={basla}
                  onPointerMove={surukle}
                  onPointerUp={bitir}
                  onPointerCancel={() => {
                    parmak.current = null;
                    setIz([]);
                  }}
                  className={`relative select-none ${arac === "bak" ? "" : "cursor-crosshair touch-none"}`}
                  style={{ aspectRatio: `${G} / ${Y}`, width: `min(100%, calc(58dvh * ${G / Y}))` }}
                >
                  <canvas ref={fotoTuvali} role="img" aria-label={m.fotografiniz} className="absolute inset-0 h-full w-full" />
                  <canvas
                    ref={sonucTuvali}
                    role="img"
                    aria-label={`${m.baslik}: ${plaka.ad[dil]}${virgul(dil)}${t.dizilim[dizilim]}`}
                    aria-hidden={!yuz}
                    data-testid="tas-foto-sonuc"
                    data-hazir={yuz && cizilen && !cizilen.hata ? cizilen.anahtar : undefined}
                    className={`absolute inset-0 h-full w-full ${yuz ? "" : "invisible"}`}
                    style={{ clipPath: `inset(0 0 0 ${arac === "bak" ? perde : 0}%)` }}
                  />
                  <svg viewBox={`0 0 ${G} ${Y}`} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                    {iz.length > 1 && (
                      <polyline points={iz.map((p) => p.join()).join(" ")} fill="none" strokeWidth={FIRCA * G * 2} strokeLinecap="round" strokeLinejoin="round" stroke={arac === "ekle" ? "#fff" : "#000"} opacity=".5" />
                    )}
                    {arac === "bak" && yuz && perde > 0 && perde < 100 && <line x1={(G * perde) / 100} x2={(G * perde) / 100} y1="0" y2={Y} stroke="#fff" strokeWidth={G / 250} />}
                    {arac === "kose" && yuz && olculenUclar && (
                      <>
                        <polygon points={yuz.kose.map((p) => p.join()).join(" ")} fill="none" stroke="#fff" strokeWidth={G / 250} />
                        <line x1={olculenUclar[0][0]} y1={olculenUclar[0][1]} x2={olculenUclar[1][0]} y2={olculenUclar[1][1]} stroke="#ff9b80" strokeWidth={G / 120} />
                      </>
                    )}
                  </svg>
                  {arac === "kose" &&
                    yuz?.kose.map(([x, y], i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={m.kose[i]}
                        className="absolute size-11 -translate-1/2 rounded-full border-2 border-white bg-black/35"
                        style={{ left: `${Math.min(100, Math.max(0, (x / G) * 100))}%`, top: `${Math.min(100, Math.max(0, (y / Y) * 100))}%` }}
                        onKeyDown={(e) => {
                          const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Kose>)[e.key];
                          if (!d) return;
                          e.preventDefault();
                          setKoseElle(true);
                          koseTasi(i, [x + (d[0] * G) / 100, y + (d[1] * G) / 100]);
                        }}
                      />
                    ))}
                </div>
              </div>
              <p role="status" className="bg-(--islak-2) px-4 py-2 text-[15px] empty:hidden">
                {bildirim || (!yuz ? m.dokun : arac === "ekle" ? m.ekleNotu : arac === "cikar" ? m.cikarNotu : arac === "kose" ? m.koseNotu : "")}
              </p>
              {arac === "bak" && yuz && (
                <label className="flex items-center gap-3 px-4 py-1" dir="ltr">
                  <span>{m.once}</span>
                  <input type="range" min={0} max={100} value={perde} onChange={(e) => setPerde(Number(e.target.value))} aria-label={m.karsilastir} className="h-11 w-full accent-white" />
                </label>
              )}
            </div>

            <div className="flex flex-col gap-5 px-4 py-4 lg:px-0">
              {foto.uyari && <p className="border-s-4 border-[#ff9b80] ps-3">{m.uyari[foto.uyari]}</p>}
              <div role="group" aria-label={m.araclar} className="grid grid-cols-4 gap-1.5">
                {ARACLAR.map((a) => (
                  <button key={a} type="button" aria-pressed={arac === a} disabled={!yuz && a !== "ekle" && a !== "kose"} onClick={() => (a === "kose" && !yuz ? koselerleSec() : setArac(a))} className={`${secili(arac === a)} disabled:opacity-40`}>
                    {m.arac[a]}
                  </button>
                ))}
              </div>
              <div className="-mt-2 flex flex-wrap gap-x-5">
                <button type="button" onClick={geriAl} disabled={!gecmis.length} className={COP}>
                  {m.geriAl}
                </button>
                {arac === "kose" && yuz && (
                  <button type="button" onClick={koselerleSec} className={COP}>
                    {m.koselerleSec}
                  </button>
                )}
                <button
                  type="button"
                  className={COP}
                  onClick={() => {
                    istek.current++;
                    setFoto(null);
                    setYuz(null);
                    setGecmis([]);
                    setDurum(null);
                  }}
                >
                  {m.yeniFoto}
                </button>
              </div>

              <div role="group" aria-label={m.yuzeyTuru} className="grid grid-cols-3 gap-1.5">
                {TURLER.map((x) => (
                  <button key={x} type="button" aria-pressed={tur === x} onClick={() => turSec(x)} className={secili(tur === x)}>
                    {m.tur[x]}
                  </button>
                ))}
              </div>

              {yuz && (
                <>
                  <div role="group" aria-label={t.stokBaslik} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
                    {plakalar.map((p) => (
                      <button key={p.id} type="button" aria-pressed={p.id === plaka.id} onClick={() => setPlakaId(p.id)} className={`w-28 shrink-0 border-2 text-start ${p.id === plaka.id ? "border-white" : "border-transparent"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- hazır küçük WebP */}
                        <img src={p.doku.kucuk} alt="" className="aspect-16/10 w-full object-cover" />
                        <span className="block px-1.5 py-1 text-sm leading-tight">{p.ad[dil]}</span>
                      </button>
                    ))}
                  </div>
                  {plaka.kelebek && (
                    <div role="group" aria-label={t.dizilimAdi} className="grid grid-cols-3 gap-1.5">
                      {(["duz", "ikili", "dortlu"] as const).map((d) => (
                        <button key={d} type="button" aria-pressed={dizilim === d} onClick={() => setIstenen(d)} className={secili(dizilim === d)}>
                          {t.dizilim[d]}
                        </button>
                      ))}
                    </div>
                  )}
                  <div>
                    <label className="block">
                      <span className="mb-1.5 block font-semibold">{m.kenar[tur === "duvar" ? "duvar" : "yatay"][olculen]}</span>
                      <input dir="ltr" inputMode="decimal" autoComplete="off" maxLength={6} value={kenar} onChange={(e) => setKenar(e.target.value)} aria-invalid={!olcuTamam} aria-describedby={olcuNotu} className="min-h-12 w-32 border border-white/50 bg-white px-3 text-lg text-(--murekkep) aria-invalid:border-2 aria-invalid:border-[#ff9b80]" />
                    </label>
                    <p id={olcuNotu} className="mt-1.5 text-[15px] text-(--islak-soluk)">
                      {olcuTamam ? m.olcuNotu : m.olcuHatasi}{" "}
                      {olcuTamam && poz && (
                        <Olcu className="font-semibold text-white">{`≈ ${Math.round(enCm)} × ${Math.round(boyCm)} cm`}</Olcu>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-x-5">
                      <button type="button" onClick={() => setOlculen(olculen === "boy" ? "en" : "boy")} className={COP}>
                        {m.digerKenar}
                      </button>
                      <button type="button" aria-pressed={cevrik} onClick={() => setCevrik(!cevrik)} className={COP}>
                        {m.cevir}
                      </button>
                    </div>
                  </div>
                  <label className="block">
                    <span className="font-semibold">{m.aciklik}</span>
                    <input type="range" min={-1} max={1} step={0.1} value={aciklik} onChange={(e) => setAciklik(Number(e.target.value))} className="h-11 w-full accent-white" />
                  </label>
                  <button type="button" disabled={!olcuTamam || !poz} onClick={() => teklif({ plaka: plaka.id, dizilim, enCm: Math.max(1, Math.round(enCm)), boyCm: Math.max(1, Math.round(boyCm)) })} className={`${IKINCIL} text-(--murekkep) disabled:opacity-50`}>
                    {m.teklif}
                  </button>
                  <p className="text-sm text-(--islak-soluk)">{m.tahmin}</p>
                </>
              )}
              <p className="text-sm text-(--islak-soluk)">{m.gizlilik}</p>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

/** Fırça yarıçapı, fotoğrafın enine oranla */
const FIRCA = 0.022;

/** Plaka ekranındaki açma düğmesi. */
export const KendiMekaniDugmesi = ({ dil, ac }: { dil: TasDili; ac: () => void }) => (
  <button type="button" onClick={ac} className={`${BIRINCIL} w-full`} data-testid="tas-kendi-ac">
    {METIN[dil].foto.ac}
  </button>
);
