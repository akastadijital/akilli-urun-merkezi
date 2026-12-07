"use client";
// Sahip: B. Raporu tarayıcının yazdırma penceresiyle PDF'e çevirir ("PDF olarak kaydet").
import { ODAK } from "../_panel/stil";

export function Yazdir() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`${ODAK} min-h-11 rounded-md bg-[#2b5a86] px-5 text-sm font-medium text-white hover:bg-[#244d73] dark:bg-[#8db4dc] dark:text-[#12171c] dark:hover:bg-[#a3c3e4]`}
    >
      Yazdır / PDF kaydet
    </button>
  );
}
