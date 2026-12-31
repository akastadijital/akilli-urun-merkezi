// /denetle denetçisi salt-okunur kalmalı: kilit yalnız beyaz listedeki komutları geçirir (.claude/hooks/denetci-kilidi.mjs).
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const KILIT = ".claude/hooks/denetci-kilidi.mjs";
const { denetle } = (await import(/* @vite-ignore */ `../../${KILIT}`)) as { denetle: (komut: string) => string | null };

describe("denetçi kilidi", () => {
  it.each([
    "git status --short && git log --oneline -20",
    "git diff origin/main...HEAD -- src/lib/ai 2>/dev/null | head -200",
    "git show HEAD:src/lib/ai/risk.ts | grep -n 'LOTO$'",
    'git grep -nE "TODO|FIXME" -- src',
    "git branch --show-current",
    "npx vitest run tests/db src/lib/ai/risk.test.ts --reporter=dot 2>&1 | tail -30",
    "npx tsc --noEmit --incremental false",
    "npm run lint",
    "npm audit --omit=dev",
    "gh pr checks 12",
    "cat .env.example",
    "find musteriler -name 'rapor.md'",
  ])("geçer: %s", (komut) => expect(denetle(komut)).toBeNull());

  it.each([
    "rm -rf src",
    "echo x > a.txt",
    "echo x >> a.txt",
    "git status; rm a",
    "git status\nrm a",
    "git status & rm a",
    "git log | tee a.txt",
    "git log --output=a.txt",
    "git log --outp=a.txt",
    "git -c core.pager=x log",
    "git grep -O'rm' x",
    "git commit -m x",
    "git push",
    "git checkout -- .",
    "git branch yeni",
    "git worktree remove x",
    'echo "$(rm a)"',
    'echo "`rm a`"',
    "cat $HOME/x",
    "cat <(rm a)",
    "find . -delete",
    "find . -exec rm {} +",
    "sort -o a b",
    "sed -i s/a/b/ x",
    "node -e 1",
    "npx tsc",
    "npx vitest run -u",
    "npx vitest run --outputFile=a",
    "npx eslint --fix",
    "npm run typecheck",
    "npm run build",
    "npm audit fix",
    "npm install x",
    "gh pr merge 1",
    "gh api repos",
    "cat .env.local",
    'cat ".e"nv.local',
    "cat .e\\nv.local",
    "cat .e*",
    "cat ?env.local",
    "grep -rn KEY .",
    "git diff --no-index /dev/null .env.local",
    "FOO=1 git log",
    "",
  ])("engeller: %s", (komut) => expect(denetle(komut)).toEqual(expect.any(String)));

  it("kanca olarak: izinliyse 0, değilse ya da girdi bozuksa 2 döner", () => {
    const kos = (input: string) => spawnSync(process.execPath, [KILIT], { input }).status;
    expect(kos(JSON.stringify({ tool_input: { command: "git status" } }))).toBe(0);
    expect(kos(JSON.stringify({ tool_input: { command: "rm a" } }))).toBe(2);
    expect(kos("bozuk")).toBe(2);
  });
});
