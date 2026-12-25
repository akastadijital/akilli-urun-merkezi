"use client";
// Sahip: B. Panel gezinmesi. Geçerli ekran aria-current="page" ile işaretlenir (koyu metin + vurgu çizgisi).
// Dar ekranda sekmeler kendi kabında yatay kayar (sayfa taşmaz).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ODAK } from "./stil";

const OGELER = [
  { ad: "Gelişim", href: "/admin/gelisim" },
  { ad: "Firmalar", href: "/admin/firmalar" },
  { ad: "Telefonda göster", href: "/admin/goster" },
  { ad: "Ölçüm", href: "/admin" },
  { ad: "Raporlar", href: "/admin/rapor" },
  { ad: "Uyum", href: "/admin/uyum" },
  { ad: "Gelen kutusu", href: "/admin/gelen-kutusu" },
  { ad: "Talepler", href: "/admin/talepler" },
  { ad: "İlgi", href: "/admin/ilgi" },
  { ad: "Değişiklikler", href: "/admin/degisiklikler" },
  { ad: "Veri", href: "/admin/veri" },
] as const;

// Kurulum sihirbazı Firmalar'ın parçası sayılır.
const EK_YOLLAR: Record<string, string[]> = { "/admin/firmalar": ["/admin/kurulum"] };
const altinda = (yol: string, kok: string) => yol === kok || yol.startsWith(`${kok}/`);
const etkinMi = (yol: string, href: string) =>
  href === "/admin" ? yol === "/admin" : [href, ...(EK_YOLLAR[href] ?? [])].some((k) => altinda(yol, k));

export function Gezinme() {
  const yol = usePathname();
  return (
    <nav aria-label="Panel" className="-mx-3 -mb-px overflow-x-auto px-1 pt-1">
      <ul className="flex min-w-max gap-3">
        {OGELER.map((o) => (
          <li key={o.href}>
            <Link
              href={o.href}
              aria-current={etkinMi(yol, o.href) ? "page" : undefined}
              className={`${ODAK} flex min-h-11 items-center border-b-2 border-transparent px-2 text-[15px] text-[#5a6672] hover:text-[#1a2430] aria-[current=page]:border-[#2b5a86] aria-[current=page]:font-medium aria-[current=page]:text-[#1a2430] dark:text-[#9aa6b2] dark:hover:text-[#e6eaee] dark:aria-[current=page]:border-[#8db4dc] dark:aria-[current=page]:text-[#e6eaee]`}
            >
              {o.ad}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
