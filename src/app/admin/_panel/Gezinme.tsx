"use client";
// Sahip: B. Panel gezinmesi. Geçerli ekran aria-current="page" ile işaretlenir.
// Dar ekranda sekmeler kendi kabında yatay kayar (sayfa taşmaz).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BASLIK_YAZISI, ODAK } from "./stil";

const OGELER = [
  { ad: "Gelişim", href: "/admin/gelisim" },
  { ad: "Firmalar", href: "/admin/firmalar" },
  { ad: "Ölçüm", href: "/admin" },
  { ad: "Raporlar", href: "/admin/rapor" },
  { ad: "Gelen kutusu", href: "/admin/gelen-kutusu" },
] as const;

const etkinMi = (yol: string, href: string) => (href === "/admin" ? yol === "/admin" : yol === href || yol.startsWith(`${href}/`));

export function Gezinme() {
  const yol = usePathname();
  return (
    <nav aria-label="Panel" className="-mb-px overflow-x-auto">
      <ul className="flex min-w-max gap-1">
        {OGELER.map((o) => (
          <li key={o.href}>
            <Link
              href={o.href}
              aria-current={etkinMi(yol, o.href) ? "page" : undefined}
              className={`${BASLIK_YAZISI} ${ODAK} flex min-h-11 items-center border-b-[3px] border-transparent px-3 text-[15px] tracking-wide text-[#a9b6c2] hover:text-white aria-[current=page]:border-[#f0b429] aria-[current=page]:text-white`}
            >
              {o.ad}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
