// @vitest-environment node
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { sayfaDilleri } from "@/lib/i18n";
import { SISTEM_METNI } from "@/lib/sistem-metni";
import ErrorPage from "./error";
import NotFound from "./not-found";

function dugmeBul(dugum: ReactNode): ReactElement<{ onClick: () => void }> | null {
  if (!isValidElement(dugum)) return null;
  const el = dugum as ReactElement<{ onClick?: () => void; children?: ReactNode }>;
  if (el.type === "button") return el as ReactElement<{ onClick: () => void }>;
  for (const c of ([] as ReactNode[]).concat(el.props.children ?? [])) {
    const b = dugmeBul(c);
    if (b) return b;
  }
  return null;
}

describe("hata sayfası (QR sayfasında geçici hata)", () => {
  it("'Tekrar dene' retry() çağırır (sunucu bileşenini yeniden çeker), reset() değil", () => {
    const retry = vi.fn();
    const reset = vi.fn();
    const dugme = dugmeBul(ErrorPage({ error: new Error("products sorgusu başarısız"), retry, reset }));
    expect(dugme).not.toBeNull();
    dugme!.props.onClick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
  });

  it("telefonun dili bilinmeden 7 dilde söyler, hata ayrıntısını göstermez", () => {
    const html = renderToStaticMarkup(
      createElement(ErrorPage, { error: new Error("products sorgusu başarısız: gizli"), retry: () => {}, reset: () => {} }),
    );
    for (const l of sayfaDilleri) {
      expect(html, l).toContain(SISTEM_METNI[l].gecici);
      expect(html, l).toContain(SISTEM_METNI[l].tekrar);
    }
    expect(html).toMatch(/lang="ar" dir="rtl"/);
    expect(html).not.toContain("gizli");
  });

  it("bulunamadı sayfası da 7 dilde", () => {
    const html = renderToStaticMarkup(createElement(NotFound));
    for (const l of sayfaDilleri) expect(html, l).toContain(SISTEM_METNI[l].yok);
  });
});
