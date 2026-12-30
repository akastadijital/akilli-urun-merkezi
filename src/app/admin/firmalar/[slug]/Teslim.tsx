"use client";
// Sahip: A. Teslim düğmesi: paketi indirir, inince teslimi kaydeder. Paket hazırlanamazsa kayıt yazılmaz.
import { useState, useTransition } from "react";
import { ANA_DUGME, IKINCIL_DUGME } from "../../kurulum/_bilesen/alanlar";
import { SOLUK } from "../../_panel/stil";
import { teslimGeriAl, teslimKaydet } from "./teslim-eylemleri";

export function Teslim({ firma, son, eksikVar, kayitVar }: { firma: string; son: { id: string; zaman: string } | null; eksikVar: boolean; kayitVar: boolean }) {
  const [mesaj, setMesaj] = useState<{ hata: boolean; yazi: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const [emin, setEmin] = useState(false);

  const teslimEt = () =>
    baslat(async () => {
      setMesaj(null);
      try {
        const r = await fetch(`/admin/firmalar/${encodeURIComponent(firma)}/teslim`);
        if (!r.ok) return setMesaj({ hata: true, yazi: (await r.text()) || "Paket hazırlanamadı." });
        const adres = URL.createObjectURL(await r.blob());
        const a = document.createElement("a");
        a.href = adres;
        a.download = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? `${firma}-teslim.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(adres), 60_000);
      } catch {
        return setMesaj({ hata: true, yazi: "Paket indirilemedi; bağlantıyı denetleyin." });
      }
      if (!kayitVar) return setMesaj({ hata: false, yazi: "Paket indi." });
      const k = await teslimKaydet(firma).catch(() => ({ tamam: false as const, neden: "Bağlantı koptu." }));
      setMesaj(k.tamam ? { hata: false, yazi: "Paket indi, teslim kaydedildi." } : { hata: true, yazi: `Paket indi ama teslim kaydedilemedi: ${k.neden}` });
    });
  const geriAl = () =>
    baslat(async () => {
      setEmin(false);
      const k = await teslimGeriAl(firma, son!.id).catch(() => ({ tamam: false as const, neden: "Bağlantı koptu." }));
      setMesaj(k.tamam ? { hata: false, yazi: "Teslim kaydı silindi." } : { hata: true, yazi: k.neden });
    });

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3" aria-busy={bekliyor}>
      <button type="button" onClick={teslimEt} disabled={bekliyor} className={ANA_DUGME}>
        {bekliyor ? "Hazırlanıyor…" : eksikVar ? "Eksiklerle teslim et" : son ? "Yeniden teslim et" : "Teslim et"}
      </button>
      {son && (
        <button type="button" onClick={() => (emin ? geriAl() : setEmin(true))} disabled={bekliyor} className={IKINCIL_DUGME}>
          {emin ? "Kaydı silmek için tekrar basın" : "Son kaydı sil"}
        </button>
      )}
      <p role="status" className={`text-sm ${mesaj?.hata ? "text-[#b3261e] dark:text-[#f2b8b5]" : SOLUK}`}>
        {mesaj?.yazi ?? (kayitVar ? "Zip iner ve teslim bugünün tarihiyle kaydedilir." : "Zip iner; teslim kaydı için veritabanı güncellemesi bekleniyor.")}
      </p>
    </div>
  );
}
