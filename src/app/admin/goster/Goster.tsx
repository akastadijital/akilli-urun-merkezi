"use client";
// Sahip: A. Yerel ağ gösterimini açar/kapatır ve seçilen ürünün QR'ını çizer (köprü: masaustu/src/goster.ts).
import { startTransition, useEffect, useState } from "react";
import { encode } from "uqr";
import type { Gosterilecek } from "@/modules/panel/goster";
import { masaustu, type GosterCevabi } from "../_panel/masaustu";
import { MUREKKEP, ODAK, SOLUK, YUZEY } from "../_panel/stil";

const DUGME = `flex min-h-11 items-center justify-center rounded-md px-5 text-[15px] font-medium disabled:opacity-50 ${ODAK}`;

function Qr({ adres }: { adres: string }) {
  const { data } = encode(adres, { ecc: "M", border: 4 });
  const yol = data.flatMap((s, y) => s.flatMap((dolu, x) => (dolu ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg viewBox={`0 0 ${data.length} ${data.length}`} role="img" aria-label="Telefonla okutulacak QR kod" className="aspect-square w-full max-w-80 rounded-md bg-white" shapeRendering="crispEdges">
      <path d={yol} fill="#000" />
    </svg>
  );
}

export function Goster({ liste }: { liste: Gosterilecek[] }) {
  const [secilen, setSecilen] = useState(liste[0].yol);
  const [durum, setDurum] = useState<GosterCevabi>(null);
  const [uygulama, setUygulama] = useState<boolean | null>(null);
  const [mesgul, setMesgul] = useState(false);

  useEffect(() => {
    const kopru = masaustu()?.goster;
    startTransition(() => setUygulama(!!kopru));
    const oku = () => void kopru?.("durum").then(setDurum).catch(() => {});
    oku();
    // Süre dolunca ya da uygulama kapatınca ekran da kapalı görünsün.
    const z = setInterval(oku, 15_000);
    return () => clearInterval(z);
  }, []);

  async function iste(ne: "ac" | "kapat") {
    setMesgul(true);
    try {
      setDurum((await masaustu()!.goster!(ne)) ?? null);
    } catch {
      setDurum({ neden: "Gösterim açılamadı. Uygulamayı yeniden başlatıp deneyin." });
    } finally {
      setMesgul(false);
    }
  }

  const acik = durum && "kok" in durum ? durum : null;
  return (
    <div className="mt-8 flex flex-col gap-6">
      <label className={`flex max-w-xl flex-col gap-2 text-sm font-medium ${MUREKKEP}`}>
        Gösterilecek ürün
        <select value={secilen} onChange={(e) => setSecilen(e.target.value)} className={`min-h-11 w-full rounded-md border border-[#c3cbd3] bg-transparent px-3 text-[15px] dark:border-[#4a5866] dark:bg-[#1a2128] ${ODAK}`}>
          {liste.map((x) => (
            <option key={x.yol} value={x.yol}>
              {x.firma} · {x.ad} ({x.tur})
            </option>
          ))}
        </select>
      </label>

      {uygulama === false && <p className={`max-w-prose text-[15px] ${SOLUK}`}>Bu ekran yalnızca masaüstü uygulamasında çalışır.</p>}
      {uygulama && !acik && (
        <button type="button" disabled={mesgul} onClick={() => void iste("ac")} className={`${DUGME} self-start bg-[#2b5a86] text-white hover:bg-[#244d73] dark:bg-[#8db4dc] dark:text-[#12171c]`}>
          Gösterimi başlat
        </button>
      )}
      {durum && "neden" in durum && (
        <p role="alert" className={`max-w-prose text-[15px] ${MUREKKEP}`}>
          {durum.neden}
        </p>
      )}
      {acik && (
        <section aria-label="Gösterim açık" className={`flex max-w-xl flex-col items-start gap-4 rounded-xl p-5 ${YUZEY}`}>
          <Qr adres={`${acik.kok}${secilen}`} />
          <p className={`text-[15px] ${MUREKKEP}`}>
            Saat {new Date(acik.bitis).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} itibarıyla kendiliğinden kapanır. Telefon yalnızca ürün sayfalarını görür; panel açılmaz.
          </p>
          <button type="button" disabled={mesgul} onClick={() => void iste("kapat")} className={`${DUGME} border border-current ${MUREKKEP}`}>
            Gösterimi kapat
          </button>
        </section>
      )}
      <ul className={`max-w-prose list-disc pl-5 text-sm leading-relaxed ${SOLUK}`}>
        <li>İlk açılışta Windows ağ izni sorabilir: özel ağlar için izin verin.</li>
        <li>Telefon açamıyorsa misafir Wi-Fi cihazları birbirinden ayırıyordur. Windows&apos;ta Mobil etkin nokta&apos;yı açıp telefonu ona bağlayın, sonra gösterimi yeniden başlatın.</li>
        <li>Bu QR yalnızca bu gösterim içindir; makineye basılmaz.</li>
      </ul>
    </div>
  );
}
