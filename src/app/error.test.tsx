// @vitest-environment node
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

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

  it("üç dilde söyler, hata ayrıntısını göstermez", () => {
    const html = renderToStaticMarkup(
      createElement(ErrorPage, { error: new Error("products sorgusu başarısız: gizli"), retry: () => {}, reset: () => {} }),
    );
    expect(html).toContain("Geçici bir sorun oluştu.");
    expect(html).toContain("A temporary problem occurred.");
    expect(html).toContain("Erneut versuchen");
    expect(html).not.toContain("gizli");
  });
});
