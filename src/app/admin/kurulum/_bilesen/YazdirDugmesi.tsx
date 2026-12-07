"use client";
// Sahip: B. Tarayıcının yazdırma penceresi (A4; "PDF olarak kaydet" de buradan). Panel çubuğu baskıda gizli
// (admin/layout.tsx print:hidden); sihirbazın adım çubuğu ve düğmeleri de print:hidden.
import { IKINCIL_DUGME } from "./alanlar";

export function YazdirDugmesi({ etiket }: { etiket: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`${IKINCIL_DUGME} border border-current/20`}>
      {etiket}
    </button>
  );
}

/** Yazdırma sayfası: A4, beyaz zemin (koyu temada da). /admin/rapor ile aynı yaklaşım. */
export function A4Stili() {
  return (
    <style>{`
      @page { size: A4; margin: 12mm; }
      @media print { body { background: #fff !important; color: #111 !important; } }
    `}</style>
  );
}
