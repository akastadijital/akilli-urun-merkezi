// "Bize yazın" yalnızca iletişim girilmişse, tıklanabilir bağlantıyla görünür.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { ILETISIM } from "@/app/(site)/site";
import { erisim } from "@/modules/musteri/veri";

vi.mock("@/modules/musteri/veri", () => ({ erisim: vi.fn(async () => ({ durum: "hata" })) }));
vi.mock("@/modules/teslim/yanit", () => ({ teslimYaniti: vi.fn() }));
vi.mock("./talepler/eylemler", () => ({ istekGonder: vi.fn() }));
import { GET } from "./paket/route";
import { DosyaOlmadi } from "./talepler/IstekFormu";

const paket = async () => (await GET(new Request("https://x.example/musteri/j/paket"), { params: Promise.resolve({ jeton: "j" }) })).text();
const asil = { ...ILETISIM };
afterEach(() => void Object.assign(ILETISIM, asil));

it("iletişim yoksa boş yönlendirme yok, yapılabilecek adım yazar", async () => {
  Object.assign(ILETISIM, { email: null, whatsapp: null });
  expect(await paket()).not.toMatch(/bize|<a /);
  const form = renderToStaticMarkup(<DosyaOlmadi no="T-ACXK22" />);
  expect(form).not.toMatch(/bize|<a /);
  expect(form).toContain("yeniden gönderin");
});

it("iletişim varsa bağlantı ve istek numarası", async () => {
  Object.assign(ILETISIM, { email: "destek@ornek.example", whatsapp: null });
  expect(await paket()).toMatch(/<a href="mailto:destek@ornek\.example\?subject=[^"]*&amp;body=[^"]*">bize yazın<\/a>/);
  expect(renderToStaticMarkup(<DosyaOlmadi no="T-ACXK22" />)).toMatch(/href="mailto:destek@ornek\.example[^"]*T-ACXK22/);
});

it("geçersiz bağlantı kime gidileceğini söyler", async () => {
  vi.mocked(erisim).mockResolvedValueOnce({ durum: "yok" } as never);
  expect(await paket()).toContain("size bu bağlantıyı gönderen kişiden");
});
