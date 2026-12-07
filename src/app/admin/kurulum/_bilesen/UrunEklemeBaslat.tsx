"use client";
// Sahip: B. Çekirdekte var olan firmaya ürün ekleme kipini açar (taslak oluşturur, 2. adıma geçer).
import { ODAK } from "../../_panel/stil";
import { urunEklemeBaslat } from "../eylemler";
import { GenelHata, useFormGonder } from "./alanlar";

export function UrunEklemeBaslat({ firma }: { firma: string }) {
  const { durum, bekliyor, onSubmit } = useFormGonder(urunEklemeBaslat);
  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="firma" value={firma} />
      <GenelHata durum={durum} />
      <button
        type="submit"
        disabled={bekliyor}
        className={`min-h-11 self-start rounded-md bg-[#2b5a86] px-5 text-[15px] font-medium text-white hover:bg-[#244d73] disabled:opacity-50 dark:bg-[#8db4dc] dark:text-[#12171c] ${ODAK}`}
      >
        {bekliyor ? "Açılıyor…" : "Ürün eklemeye başla"}
      </button>
    </form>
  );
}
