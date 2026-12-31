// Sahip: A. Müşteri sayfalarının ortak altı: ne kaydedilir + gizlilik bağlantısı. Basılmaz.
import type { ReactNode } from "react";
import { SOLUK } from "@/app/admin/_panel/stil";

export default function MusteriDuzeni({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <footer className={`mx-auto w-full max-w-3xl px-4 pb-10 text-sm sm:px-6 print:hidden ${SOLUK}`}>
        Bu sayfada adınız istenmez. Kılavuzu onaylayanın adı ve unvanı onay kaydından gelir. Gönderdiğiniz istek ve eklediğiniz PDF kaydedilir; içine gerekmeyen
        kişisel bilgi yazmayın.{" "}
        <a href="/gizlilik?dil=tr" className="inline-flex min-h-11 items-center underline underline-offset-4">
          Gizlilik
        </a>
      </footer>
    </>
  );
}
