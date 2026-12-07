import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { githubOku, prSatiri } from "./github";

const pulls = JSON.parse(readFileSync(join(__dirname, "fixtures", "pulls.json"), "utf8")) as Record<string, unknown>[];
const json = (v: unknown, durum = 200) =>
  new Response(JSON.stringify(v), { status: durum, headers: { "content-type": "application/json" } });

describe("prSatiri", () => {
  it("dal önekinden kulvar, birleşme tarihi", () => {
    const b = prSatiri(pulls[0]);
    expect(b).toMatchObject({ numara: 31, kulvar: "B", yazar: "pucrix", tarih: "2026-12-07T10:00:00Z", ci: "yok" });
    expect(prSatiri(pulls[1]).kulvar).toBe("A");
    expect(prSatiri(pulls[2]).kulvar).toBe("ortak");
    expect(prSatiri(pulls[2]).tarih).toBe("2026-12-07T12:00:00Z"); // açık: created_at
  });
});

describe("githubOku", () => {
  function sahte(ck: (url: string) => Response) {
    const cagrilar: { url: string; headers: Record<string, string> }[] = [];
    const getir = (async (url: string, init?: RequestInit) => {
      cagrilar.push({ url, headers: init?.headers as Record<string, string> });
      const yol = url.replace("https://api.github.com/repos/o/r", "");
      if (yol.startsWith("/pulls?state=closed")) return json([pulls[0], pulls[3]]);
      if (yol.startsWith("/pulls?state=open")) return json([pulls[1], pulls[2]]);
      if (yol === "/contents/docs/durum.md") return new Response("## Engeller\n- **a**\n");
      if (yol === "/contents/docs/kararlar.md") return new Response("# K");
      if (yol === "/contents/supabase/migrations")
        return json([{ name: "0001_init.sql" }, { name: "README.md" }, { name: "20261208090000_ext_huni.sql" }]);
      return ck(yol);
    }) as unknown as typeof fetch;
    return { getir, cagrilar };
  }

  it("uç noktaları belirteçle çağırır; yalnızca birleşenler birlesen'e girer; CI durumu", async () => {
    const { getir, cagrilar } = sahte((yol) => {
      if (yol === "/commits/bbb222/check-runs")
        return json({ check_runs: [{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "skipped" }] });
      if (yol === "/commits/ccc333/check-runs") return json({ check_runs: [{ status: "in_progress", conclusion: null }] });
      return json({}, 404);
    });
    const s = await githubOku("o/r", "tok", getir);
    expect(s.birlesen.map((p) => p.numara)).toEqual([31]);
    expect(s.acik.map((p) => [p.numara, p.ci])).toEqual([[32, "basarili"], [33, "suruyor"]]);
    expect(s.durumMd).toContain("Engeller");
    expect(s.migrationDosyalari).toEqual(["0001_init.sql", "20261208090000_ext_huni.sql"]);
    const urller = cagrilar.map((c) => c.url.replace("https://api.github.com/repos/o/r", ""));
    expect(urller).toContain("/pulls?state=closed&per_page=30&sort=updated&direction=desc");
    expect(urller).toContain("/pulls?state=open");
    expect(urller).toContain("/commits/bbb222/check-runs");
    expect(cagrilar.every((c) => c.headers.Authorization === "Bearer tok")).toBe(true);
    expect(cagrilar.find((c) => c.url.endsWith("docs/durum.md"))?.headers.Accept).toBe("application/vnd.github.raw");
  });

  it("başarısız CI ve check-runs hatası", async () => {
    const { getir } = sahte((yol) =>
      yol.includes("bbb222") ? json({ check_runs: [{ status: "completed", conclusion: "failure" }] }) : json({}, 500),
    );
    const s = await githubOku("o/r", "tok", getir);
    expect(s.acik.map((p) => p.ci)).toEqual(["basarisiz", "yok"]);
  });

  it("check-runs izni yoksa Actions iş akışı koşularından okur", async () => {
    const { getir, cagrilar } = sahte((yol) => {
      if (yol.includes("/check-runs")) return json({}, 403);
      if (yol.startsWith("/actions/runs?head_sha=bbb222"))
        return json({ workflow_runs: [{ status: "completed", conclusion: "success" }] });
      if (yol.startsWith("/actions/runs?head_sha=ccc333")) return json({ workflow_runs: [{ status: "in_progress", conclusion: null }] });
      return json({}, 500);
    });
    const s = await githubOku("o/r", "tok", getir);
    expect(s.acik.map((p) => p.ci)).toEqual(["basarili", "suruyor"]);
    expect(cagrilar.some((c) => c.url.includes("/actions/runs?head_sha=bbb222"))).toBe(true);
  });

  const sabit = (r: () => Response) => (async () => r()) as unknown as typeof fetch;
  const HIZ = "GitHub hız sınırı; birkaç dakika sonra yenileyin";
  const IZIN = "GitHub belirtecinin izni yetmiyor (Contents, Pull requests ve Actions: Read gerekir)";

  it("403 + x-ratelimit-remaining: 0 ve 429 hız sınırı mesajı fırlatır", async () => {
    const r403 = () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0" } });
    await expect(githubOku("o/r", "tok", sabit(r403))).rejects.toThrow(HIZ);
    await expect(githubOku("o/r", "tok", sabit(() => json({}, 429)))).rejects.toThrow(HIZ);
  });

  it("diğer 403 ve 404 izin mesajı fırlatır", async () => {
    const r403 = () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "4999" } });
    await expect(githubOku("o/r", "tok", sabit(r403))).rejects.toThrow(IZIN);
    await expect(githubOku("o/r", "tok", sabit(() => json({}, 403)))).rejects.toThrow(IZIN);
    await expect(githubOku("o/r", "tok", sabit(() => json({}, 404)))).rejects.toThrow(IZIN);
  });

  it("401 geçersiz belirteç; zaman aşımı ulaşılamadı", async () => {
    await expect(githubOku("o/r", "tok", sabit(() => json({}, 401)))).rejects.toThrow(
      "GitHub belirteci geçersiz ya da süresi dolmuş",
    );
    const zaman = (async (_u: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException("zaman aşımı", "TimeoutError");
    }) as unknown as typeof fetch;
    await expect(githubOku("o/r", "tok", zaman)).rejects.toThrow("GitHub'a ulaşılamadı");
  });
});
