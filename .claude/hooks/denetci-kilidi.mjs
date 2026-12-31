// `denetci` alt ajanının Bash kilidi (PreToolUse). Beyaz liste: burada yazmayan her komut reddedilir.
// Amaç: denetçi dosya, git geçmişi ya da uzak sistem değiştiremesin, gizli anahtar okuyamasın.
// Sınır: testler depo kodunu çalıştırır; kilit, komutun kendisini denetler, testin içini değil.
// Sınama: tests/depo/denetci-kilidi.test.ts
import { pathToFileURL } from "node:url";

const GIT_OKUR = new Set(["log", "show", "diff", "status", "ls-files", "ls-tree", "blame", "grep", "rev-parse", "rev-list", "merge-base", "shortlog", "check-ignore"]);
const DUZ_OKUR = new Set(["cat", "head", "tail", "wc", "ls", "cut", "tr", "echo", "stat"]);
const GH_OKUR = { pr: ["list", "view", "checks", "diff"], run: ["list", "view"] };

/** Komutu kabuk gibi parçalara böler; yönlendirme, değişken ve iç komut görürse hata verir. */
function parcala(komut) {
  const metin = komut.trim().replace(/\s2>(?:&1|\/dev\/null)(?=\s|$)/g, " ");
  const parcalar = [[]];
  let soz = null;
  let tirnak = "";
  const bitir = () => {
    if (soz !== null) parcalar.at(-1).push(soz);
    soz = null;
  };
  for (let i = 0; i < metin.length; i++) {
    const h = metin[i];
    if (tirnak === "'") {
      if (h === "'") tirnak = "";
      else soz += h;
    } else if (h === "`" || (h === "$" && /[\w({'"@*#?!$-]/.test(metin[i + 1] ?? ""))) {
      throw new Error("değişken ya da iç komut kullanılamaz (düz metinse tek tırnak kullan)");
    } else if (h === "\\") {
      soz = (soz ?? "") + (tirnak && !/["\\$`]/.test(metin[i + 1] ?? "") ? "\\" : "") + (metin[++i] ?? "");
    } else if (tirnak) {
      if (h === '"') tirnak = "";
      else soz += h;
    } else if (h === "'" || h === '"') {
      tirnak = h;
      soz ??= "";
    } else if (/[<>(){}]/.test(h)) {
      throw new Error(`"${h}" kullanılamaz: yönlendirme ve gruplama kapalı`);
    } else if (/[|&;\n\r]/.test(h)) {
      const cift = metin[i + 1] === h && h !== ";";
      if (h === "&" && !cift) throw new Error("arka plan işi (&) kapalı");
      if (cift) i++;
      bitir();
      parcalar.push([]);
    } else if (/\s/.test(h)) {
      bitir();
    } else {
      soz = (soz ?? "") + h;
    }
  }
  if (tirnak) throw new Error("kapanmamış tırnak");
  bitir();
  return parcalar.filter((p) => p.length > 0);
}

function gizliMi(soz) {
  const yol = soz.replace(/\\/g, "/");
  if (/\.env(?!\.example\b)(?![a-z])/i.test(yol) || /(^|[/:])secrets(\/|$)/i.test(yol)) return true;
  return /(^|[/:])\.[^/]*[*?[]/.test(yol) || /(^|[/:])[*?[][^/]*env/i.test(yol); // .e* gibi kalıplar .env'i yakalar
}

/** Tek komut: izinliyse null, değilse ret nedeni. */
function neden([ad, ...a]) {
  const secenek = a.filter((x) => x.startsWith("-"));
  const var_ = (k) => secenek.some((x) => k.test(x));
  if (a.some(gizliMi)) return "gizli dosya (.env, secrets) okunamaz";

  if (DUZ_OKUR.has(ad)) return null;
  if (ad === "grep") return var_(/^-[a-zA-Z]*[rRd]|^--(r|d(?!evices)|exclude|include)/) ? "klasör taraması için Grep aracını kullan" : null;
  if (ad === "sort") return var_(/^-[a-zA-Z]*[oT]|^--(o|c|t|f)/) ? "sort yalnız ekrana yazar" : null;
  if (ad === "uniq") return a.length > secenek.length ? "uniq'e dosya verilmez" : null;
  if (ad === "find") return var_(/^-(delete|exec|ok|fprint|fls)/) ? "find yalnız listeler" : null;

  if (ad === "git") {
    while (a[0] === "--no-pager" || a[0] === "--no-optional-locks") a.shift();
    const [alt, ...kalan] = a;
    if (alt === "worktree") return kalan.join(" ") === "list" ? null : "yalnız `git worktree list`";
    if (alt === "branch") return kalan.every((x) => /^(-a|-r|-v|-vv|--show-current)$/.test(x)) ? null : "yalnız dal listesi";
    if (!GIT_OKUR.has(alt)) return `git ${alt ?? ""} izinli değil`;
    if (var_(/^--(ou|op|ext|textc|no-i|filters)/)) return "bu git seçeneği yazar ya da program çalıştırır";
    if (alt === "grep" && var_(/^-[a-zA-Z]*O/)) return "git grep -O program açar";
    return null;
  }

  if (ad === "gh") {
    if (!GH_OKUR[a[0]]?.includes(a[1])) return "gh yalnız pr list/view/checks/diff ve run list/view";
    return var_(/^(-w|--web)/) ? "tarayıcı açılmaz" : null;
  }

  if (ad === "npm") {
    const k = a.join(" ");
    if (k === "run lint" || k === "test") return null;
    if (/^audit( --(json|omit=dev|audit-level=\w+))*$/.test(k) || /^ls( [\w@/.=-]+)*$/.test(k)) return null;
    if (/typecheck|check$/.test(k)) return "dosya üretir; yerine: npx tsc --noEmit --incremental false";
    return "npm yalnız: run lint, test, audit, ls";
  }

  if (ad === "npx") {
    if (a[0] === "--no-install") a.shift();
    const [arac, ...kalan] = a;
    if (arac === "tsc") return kalan.join(" ") === "--noEmit --incremental false" ? null : "yalnız: npx tsc --noEmit --incremental false";
    if (arac === "eslint") return kalan.every((x) => !x.startsWith("-") || x === "--quiet") ? null : "eslint yalnız dosya yolu ve --quiet alır";
    if (arac === "vitest") {
      if (kalan[0] !== "run") return "yalnız `npx vitest run`";
      return kalan.every((x) => !x.startsWith("-") || /^(-t|--reporter=(dot|verbose|default))$/.test(x)) ? null : "vitest yalnız dosya yolu, -t ve --reporter alır";
    }
    return "npx yalnız: vitest run, eslint, tsc";
  }
  return `"${ad}" izinli listede yok`;
}

/** İzinliyse null, değilse Türkçe ret nedeni. */
export function denetle(komut) {
  try {
    const parcalar = parcala(komut);
    if (parcalar.length === 0) return "boş komut";
    for (const p of parcalar) {
      const n = neden(p);
      if (n) return n;
    }
    return null;
  } catch (hata) {
    return hata.message;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let ret;
  try {
    let girdi = "";
    for await (const parca of process.stdin) girdi += parca;
    ret = denetle(JSON.parse(girdi).tool_input.command);
  } catch (hata) {
    ret = `kilit girdiyi okuyamadı: ${hata.message}`;
  }
  if (ret) {
    console.error(`Denetçi salt-okunurdur: ${ret}`);
    process.exit(2); // 2 = komut engellenir
  }
}
