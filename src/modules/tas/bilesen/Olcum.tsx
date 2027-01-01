"use client";
// Anonim sayım: plaka sayfası açıldı, teklif özeti açıldı, WhatsApp / e-posta düğmesine dokunuldu. Ölçü, mesaj, ad ve telefon
// gönderilmez. Örnek firma ölçülmez. Adres ve gövde sözleşmesi: docs/sozlesmeler.md (/api/tas-olcum).
import { useEffect, useRef } from "react";
import { METIN } from "../metin";
import type { OlcumHedefi } from "../olcum";
import type { Kanallar } from "../teklif";
import type { TasDili } from "../tip";
import { IKINCIL } from "./ortak";

type Olay = "open" | "summary" | "whatsapp" | "email";

/** Sekme boyunca aynı rastgele numara; saklama kapalıysa her olayda yenisi. */
export function oturum(): string {
  const yeni = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
  try {
    const eski = sessionStorage.getItem("tas_sid");
    if (eski) return eski;
    const id = yeni();
    sessionStorage.setItem("tas_sid", id);
    return id;
  } catch {
    return yeni();
  }
}

/** Hata kullanıcı akışını bozmaz. */
export function olc(hedef: OlcumHedefi, olay: Olay): void {
  if (!hedef) return;
  try {
    void fetch("/api/tas-olcum", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ company: hedef.firma, slab: hedef.plaka, locale: hedef.dil, event: olay, sessionId: oturum() }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ölçüm hatası yutulur
  }
}

/** Sayfa gösterilince bir kez sayar; dil değiştirmek ya da ölçü yazmak yeniden saymaz. */
export function AcilisOlcumu({ hedef, olay }: { hedef: OlcumHedefi; olay: "open" | "summary" }) {
  const sayilan = useRef<string | null>(null);
  useEffect(() => {
    const anahtar = hedef && `${olay}:${hedef.firma}/${hedef.plaka}`;
    if (!anahtar || sayilan.current === anahtar) return;
    sayilan.current = anahtar;
    olc(hedef, olay);
  }, [hedef, olay]);
  return null;
}

/** Yalnızca tanımlı kanalın düğmesi. */
export function KanalDugmeleri({ dil, kanal, hedef }: { dil: TasDili; kanal: Kanallar; hedef: OlcumHedefi }) {
  const t = METIN[dil];
  return (
    <>
      {kanal.whatsapp && (
        <a href={kanal.whatsapp} target="_blank" rel="noopener noreferrer" className={IKINCIL} onClick={() => olc(hedef, "whatsapp")}>
          {t.whatsapp}
        </a>
      )}
      {kanal.eposta && (
        <a href={kanal.eposta} className={IKINCIL} onClick={() => olc(hedef, "email")}>
          {t.eposta}
        </a>
      )}
    </>
  );
}
