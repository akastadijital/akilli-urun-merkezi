import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { durumAyristir, istekAcikMi, temizle } from "./durum";

const durumMd = readFileSync(join(__dirname, "fixtures", "durum.md"), "utf8");
const kararlarMd = [
  "# Kararlar",
  "",
  "| Tarih | Karar | Gerekçe | Kim |",
  "| --- | --- | --- | --- |",
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => `| 2026-12-0${n} | Karar ${n} | Neden ${n} | B |`),
  "",
  "## Açık kararlar",
  "- [ ] Marka adı",
].join("\n");

describe("durumAyristir", () => {
  const o = durumAyristir(durumMd, kararlarMd);

  it("istekler: 3 satır, açık olanlar başta", () => {
    expect(o.istekler).toHaveLength(3);
    expect(o.istekler?.[0]).toEqual({
      tarih: "2026-12-07",
      yon: "B → A",
      istek: "Demo paketi nasıl kullanılsın?",
      durum: "açık",
    });
    expect(o.istekler?.slice(1).map((i) => i.yon)).toEqual(["B → A", "A → B"]);
  });

  it("kalın '**açık**' durumu da açık sayılır", () => {
    const md = "## İstekler\n| T | Y | İ | D |\n| - | - | - | - |\n| 1 | A | x | yapıldı |\n| 2 | B | y | **açık** (not) |";
    expect(durumAyristir(md, "").istekler?.[0].istek).toBe("y");
  });

  it("engeller: madde metinleri", () => {
    expect(o.engeller).toEqual(["Geliştirme DB: migration uygulanmadı", "Gerçek kılavuz henüz yok"]);
  });

  it("kararlar: ilk tablodan ilk 5 satır; açık kararlar sayılmaz", () => {
    expect(o.kararlar).toHaveLength(5);
    expect(o.kararlar?.[0]).toEqual({ tarih: "2026-12-01", baslik: "Karar 1" });
    expect(durumAyristir(durumMd, kararlarMd, 20).kararlar).toHaveLength(7);
  });

  it("başlık yoksa alan null, fırlatmaz", () => {
    expect(durumAyristir("# boş", "# boş")).toEqual({ istekler: null, engeller: null, kararlar: null });
  });

  it("temizle vurguyu atar, tanımlayıcılardaki alt çizgiyi korur", () => {
    expect(temizle("**açık** `chat_logs.topic` _vurgu_ SUPABASE_SERVICE_ROLE_KEY")).toBe(
      "açık chat_logs.topic vurgu SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("temizle: kod aralığı içeriğini aynen korur", () => {
    expect(temizle("`core_*` dosyaları")).toBe("core_* dosyaları");
    expect(temizle("`chat_logs`")).toBe("chat_logs");
    expect(temizle("`_id` ve `__init__`")).toBe("_id ve __init__");
    expect(temizle("**kalın** `a*b`")).toBe("kalın a*b");
  });

  it("istekAcikMi: durum (işaretler atılınca) 'açık' ile başlar", () => {
    const i = (durum: string) => ({ tarih: "", yon: "", istek: "", durum });
    expect(istekAcikMi(i("**açık**"))).toBe(true);
    expect(istekAcikMi(i("Açık, bekliyor"))).toBe(true);
    expect(istekAcikMi(i("**yapıldı** (PR #13)"))).toBe(false);
  });
});

describe("docs/kararlar.md (gerçek dosya)", () => {
  it("her tarihli karar satırı panelin okuduğu ilk tabloda; en yeni karar panelde görünür", () => {
    const md = readFileSync(join(process.cwd(), "docs", "kararlar.md"), "utf8").replace(/\r\n?/g, "\n");
    const satirlar = md.split("\n");
    const bas = satirlar.findIndex((s) => /^\|\s*Tarih\s*\|/.test(s));
    let son = bas;
    while (son + 1 < satirlar.length && satirlar[son + 1].startsWith("|")) son++;
    const disarida = satirlar.filter((s, i) => /^\|\s*\d{4}-\d{2}-\d{2}\s*\|/.test(s) && (i < bas || i > son));
    expect(disarida, "ilk tablonun dışında kalan karar satırı (panel göremez)").toEqual([]);
    const tarihler = satirlar.slice(bas, son + 1).map((s) => /^\|\s*(\d{4}-\d{2}-\d{2})/.exec(s)?.[1]).filter(Boolean) as string[];
    const enYeni = [...tarihler].sort().at(-1);
    const ozet = durumAyristir("", md);
    expect(ozet.kararlar?.[0]?.tarih).toBe(enYeni);
  });
});
