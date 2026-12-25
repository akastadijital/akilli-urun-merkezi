"use client";
// Sahip: A. Yedek parça ve basılı kopya bağlantısı: dokununca mesaja talep numarası eklenir ve talep kaydedilir.
import { useRef, useState, type ReactNode } from "react";
import type { SayfaDili } from "@/lib/types";
import { talepGonder } from "./gonder";
import { numaraEkle, TALEP_ETIKETI, talepNo, type TalepTuru } from "./numara";

export function TalepBaglantisi({
  href,
  tur,
  productSlug,
  locale,
  parca,
  kaydet = true,
  onClick,
  className,
  children,
}: {
  href: string;
  tur: TalepTuru;
  productSlug: string;
  locale: SayfaDili;
  parca?: string | null;
  /** false: satış demosu ve panel önizlemesi (numara mesaja yazılır, kayıt açılmaz) */
  kaydet?: boolean;
  onClick?: () => void;
  className?: string;
  children: ReactNode;
}) {
  // Aynı parçaya ikinci dokunuş aynı numaradır; başka parça yeni numara alır.
  const numaralar = useRef(new Map<string, string>());
  const [son, setSon] = useState<{ href: string; no: string } | null>(null);
  return (
    <>
      <a
        href={href}
        target={href.startsWith("https:") ? "_blank" : undefined}
        rel="noopener noreferrer"
        className={className}
        onClick={(e) => {
          const no = numaralar.current.get(href) ?? talepNo();
          numaralar.current.set(href, no);
          // Bağlantı bu dokunuşta numaralı mesajı açar.
          e.currentTarget.href = numaraEkle(href, `${TALEP_ETIKETI[locale]}: ${no}`);
          setSon({ href, no });
          if (kaydet) talepGonder({ no, tur, productSlug, locale, parca });
          onClick?.();
        }}
      >
        {children}
      </a>
      <span role="status" className={son?.href === href ? "mt-1 block text-sm" : "sr-only"}>
        {son?.href === href && (
          <>
            {TALEP_ETIKETI[locale]}: <span dir="ltr" className="font-mono select-all">{son.no}</span>
          </>
        )}
      </span>
    </>
  );
}
