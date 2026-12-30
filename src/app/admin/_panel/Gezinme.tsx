"use client";
// Panel gezinmesi: geniş ekranda solda gruplu menü, dar ekranda üstte yatay kayan sekmeler (sayfa taşmaz).
// Geçerli ekran aria-current="page" ile işaretlenir.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GRUPLAR } from "./ekranlar";
import { ODAK, SOLUK } from "./stil";

// Kurulum sihirbazı Firmalar'ın parçası sayılır.
const EK_YOLLAR: Record<string, string[]> = { "/admin/firmalar": ["/admin/kurulum"] };
const altinda = (yol: string, kok: string) => yol === kok || yol.startsWith(`${kok}/`);
const etkinMi = (yol: string, href: string) =>
  href === "/admin" ? yol === "/admin" : [href, ...(EK_YOLLAR[href] ?? [])].some((k) => altinda(yol, k));

export function Gezinme() {
  const yol = usePathname();
  return (
    <nav aria-label="Panel" className="-mx-3 overflow-x-auto px-1 lg:mx-0 lg:overflow-visible lg:px-0">
      <div className="flex min-w-max gap-1 lg:min-w-0 lg:flex-col lg:gap-5">
        {GRUPLAR.map((g) => (
          <div key={g.ad}>
            <p aria-hidden className={`hidden px-3 pb-1 text-xs lg:block ${SOLUK}`}>
              {g.ad}
            </p>
            <ul aria-label={g.ad} className="flex gap-1 lg:flex-col lg:gap-0.5">
              {g.ekranlar.map((o) => (
                <li key={o.href}>
                  <Link
                    href={o.href}
                    aria-current={etkinMi(yol, o.href) ? "page" : undefined}
                    className={`${ODAK} flex min-h-11 items-center rounded-md px-3 text-[15px] text-[#4d5965] hover:bg-[#e9edf1] hover:text-[#1a2430] aria-[current=page]:bg-[#e2e9f0] aria-[current=page]:font-medium aria-[current=page]:text-[#1a2430] lg:min-h-9 dark:text-[#9aa6b2] dark:hover:bg-[#212a33] dark:hover:text-[#e6eaee] dark:aria-[current=page]:bg-[#26303a] dark:aria-[current=page]:text-[#e6eaee]`}
                  >
                    {o.ad}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
