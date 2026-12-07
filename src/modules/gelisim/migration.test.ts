import { describe, expect, it } from "vitest";
import { migrationAdi, migrationFarki } from "./migration";

describe("migrationAdi", () => {
  it("zaman damgasını ve uzantıyı atar", () => {
    expect(migrationAdi("20261208090000_ext_huni.sql")).toBe("ext_huni");
    expect(migrationAdi("0001_init.sql")).toBe("init");
  });
});

describe("migrationFarki", () => {
  it("depoda olup uygulanmayanları depo sırasıyla verir", () => {
    expect(migrationFarki(["init", "core_onay_kilidi", "ext_huni"], ["ext_huni", "init"])).toEqual({
      eksik: ["core_onay_kilidi"],
    });
    expect(migrationFarki(["a"], ["a"])).toEqual({ eksik: [] });
  });
});
