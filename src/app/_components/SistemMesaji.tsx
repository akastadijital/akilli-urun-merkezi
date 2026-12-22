"use client";
// Sahip: A. "Bulunamadı" ve hata sayfalarının metni. Bu sınırlarda sunucu telefonun dilini bilmez: sunucu 7 dili birlikte yazar
// (betiksiz de okunur), telefon açılınca yalnızca kendi dilini gösterir: önce dil seçiciden gelen `?dil=`, sonra telefonun dili.
import { useSyncExternalStore } from "react";
import { sayfaDilleri, sayfaDiliSec, yon } from "@/lib/i18n";
import { SISTEM_METNI, type SistemMetni } from "@/lib/sistem-metni";
import type { SayfaDili } from "@/lib/types";

const abonelikYok = () => () => {};
const telefondakiDil = (): SayfaDili =>
  sayfaDiliSec(new URLSearchParams(window.location.search).get("dil") ?? undefined, (navigator.languages ?? [navigator.language]).join(",")).dil;
/** Son kullanıcının makine başında açtığı sayfalar; panelde ve tanıtım sitesinde acil durum satırı gösterilmez. */
const makineSayfasi = () => /^\/(p|c|demo)\//.test(window.location.pathname);

const useDiller = () => {
  const dil = useSyncExternalStore(abonelikYok, telefondakiDil, () => null);
  return dil ? [dil] : sayfaDilleri;
};

export function SistemMesaji({ metin }: { metin: "yok" | "gecici" }) {
  const diller = useDiller();
  const acil = useSyncExternalStore(abonelikYok, makineSayfasi, () => false);
  return diller.map((d) => (
    <div key={d} lang={d} dir={yon(d)} className="flex flex-col gap-2 text-lg">
      <p>{SISTEM_METNI[d][metin]}</p>
      {acil && <p className="font-semibold">{SISTEM_METNI[d].acil}</p>}
    </div>
  ));
}

export function SistemSozcugu({ metin }: { metin: keyof SistemMetni }) {
  return useDiller().map((d, i) => (
    <span key={d}>
      {i > 0 && " · "}
      <bdi lang={d}>{SISTEM_METNI[d][metin]}</bdi>
    </span>
  ));
}
