import { describe, expect, it } from "vitest";
import { taniAcik } from "./tani";

const istek = (baslik?: string) => new Request("http://127.0.0.1/api/chat", { method: "POST", headers: baslik ? { "x-ai-tani": baslik } : {} });
const masaustuTest = { UYGULAMA_ORTAMI: "test", HOSTNAME: "127.0.0.1" };

describe("taniAcik", () => {
  it("yalnız TEST + loopback sunucu + açık başlık", () => {
    expect(taniAcik(istek("1"), masaustuTest)).toBe(true);
  });
  it("canlıda, dışa açık sunucuda ya da başlıksız kapalı", () => {
    expect(taniAcik(istek("1"), { ...masaustuTest, UYGULAMA_ORTAMI: "canli" })).toBe(false);
    expect(taniAcik(istek("1"), { ...masaustuTest, UYGULAMA_ORTAMI: undefined })).toBe(false);
    expect(taniAcik(istek("1"), { ...masaustuTest, HOSTNAME: "0.0.0.0" })).toBe(false);
    expect(taniAcik(istek("1"), { UYGULAMA_ORTAMI: "test" })).toBe(false);
    expect(taniAcik(istek(), masaustuTest)).toBe(false);
    expect(taniAcik(istek("true"), masaustuTest)).toBe(false);
  });
});
