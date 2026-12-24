import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect, it } from "vitest";
import { wordPdf } from "./word";

const B = new Uint8Array([1, 2, 3]);
it("PDF ve sayfa sayısı döner; müşteri belgesi geçici klasörde kalmaz", async () => {
  let klasor = "";
  const r = await wordPdf(B, 1000, async (girdi, cikti) => {
    klasor = dirname(girdi);
    await writeFile(cikti, "%PDF-1.7 x");
    return "PID 12\r\nTAMAM 7\r\n";
  });
  expect(r).toMatchObject({ tamam: true, sayfa: 7 });
  expect(existsSync(klasor)).toBe(false);
});
it("hata nedeni aynen döner; PDF yazılmadan TAMAM denirse kabul edilmez", async () => {
  for (const neden of ["word-yok", "degisiklik", "acilamadi", "zaman-asimi"]) expect(await wordPdf(B, 1000, async () => `PID 3\r\nHATA ${neden}\r\n`)).toEqual({ tamam: false, neden });
  expect(await wordPdf(B, 1000, async () => "TAMAM 3")).toEqual({ tamam: false, neden: "acilamadi" });
  expect(await wordPdf(B, 1000, async () => "")).toEqual({ tamam: false, neden: "acilamadi" });
  expect(await wordPdf(new Uint8Array(), 1000, async () => "TAMAM 1")).toEqual({ tamam: false, neden: "acilamadi" });
});
