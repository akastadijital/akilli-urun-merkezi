"use client";
// Sahip: B. Raporu tarayıcının yazdırma penceresiyle PDF'e çevirir ("PDF olarak kaydet").
export function Yazdir() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="min-h-11 rounded-full bg-neutral-900 px-5 text-sm font-medium text-white dark:bg-neutral-100 dark:text-neutral-900"
    >
      Yazdır / PDF kaydet
    </button>
  );
}
