// Electron ana süreci: kurulum → güncelleme denetimi → yerel Next sunucusu → panel penceresi.
// Birim testi yok; parçalar (anahtarlar, sunucu, dogrula, guncelleme) ayrı test edilir.
import { CancellationToken } from "builder-util-runtime";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces, userInfo } from "node:os";
import { gosterimAc, yerelIp, type Gosterim } from "./goster";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  Notification,
  safeStorage,
  session,
  shell,
  type MenuItemConstructorOptions,
  type UtilityProcess,
} from "electron";
import type { AppUpdater } from "electron-updater";
import { ANAHTAR_DOSYASI, anahtarKasasi, type Anahtarlar, type Sifreleyici } from "./anahtarlar";
import { acilisKarari, anahtarDogrula, type DogrulamaSonucu } from "./dogrula";
import { PANELE_DON_EKLE, PANELE_DON_KALDIR, panelDisiSayfa, pdfYolu, yerelAdres } from "./gezinme";
import { guncellemeKarari, guncelleyiciKur, indir, kurVeYenidenAc } from "./guncelleme";
import { KANAL_KAYDET, KANAL_MEVCUT, type KurulumMevcut } from "./kurulum/kanallar";
import { bosPortBul, gizle, sunucuOrtami, sunucuyuBaslat, sunucuyuBekle, yapilandirmaOku, type SunucuAyari, type Yapilandirma } from "./sunucu";
import { wordPdf, type WordSonucu } from "./word";
import { SAKLANAN, yedekAl, yedekGerekli } from "./yedek";
import { rastgeleYetki, yetkiBasligi } from "./yetki";

/** Masaüstü uygulaması Gelişim ekranında açılır. */
const ACILIS_YOLU = "/admin/isler";
/** Paketin ortamı derlemede belirlenir (scripts/yapilandirma.mjs); TEST ve CANLI ayrı uygulamalardır. */
const YAPILANDIRMA = yapilandirmaDosyasi();
const ORTAM = YAPILANDIRMA.ortam;
const BASLIK = ORTAM === "canli" ? "Akıllı Ürün Merkezi CANLI" : "Akıllı Ürün Merkezi";
const GUNCELLEME_ZAMAN_ASIMI_MS = 10_000;
const SAATLIK_MS = 60 * 60 * 1000;
const BEKLEME_MS = 30_000;

const DUMAN = process.argv.includes("--duman-testi");

// Hata penceresi IPC kanalları (src/hata/preload.ts ile aynı olmalı).
const KANAL_HATA_BILGI = "hata:bilgi";
const KANAL_HATA_YENIDEN = "hata:yeniden-dene";
const KANAL_HATA_ANAHTAR = "hata:anahtarlari-degistir";
// Panel penceresi (src/panel/preload.ts ile aynı olmalı).
const KANAL_PANEL_PDF = "panel:pdf";
const KANAL_PANEL_WORD = "panel:word";
const KANAL_PANEL_GOSTER = "panel:goster";

// ---------- yollar ----------

/** Paketlide resources/sunucu, geliştirmede masaustu/sunucu. */
function sunucuKlasoru(): string {
  return app.isPackaged ? join(process.resourcesPath, "sunucu") : join(__dirname, "..", "sunucu");
}

/** dist/ ile aynı seviyedeki src/ (kurulum ve hata sayfaları derlenmez). */
const kaynak = (...p: string[]) => join(__dirname, "..", "src", ...p);

function yapilandirmaDosyasi(): Yapilandirma {
  try {
    return yapilandirmaOku(readFileSync(join(sunucuKlasoru(), "yapilandirma.json"), "utf8"));
  } catch {
    return yapilandirmaOku("");
  }
}

// ---------- anahtar kasası ----------

const sifreleyici: Sifreleyici = {
  kullanilabilir: () => safeStorage.isEncryptionAvailable(),
  sifrele: (d) => safeStorage.encryptString(d),
  coz: (b) => safeStorage.decryptString(b),
};

let kasa: ReturnType<typeof anahtarKasasi> | null = null;
function kasaAl() {
  kasa ??= anahtarKasasi(join(app.getPath("userData"), ANAHTAR_DOSYASI), sifreleyici);
  return kasa;
}

// ---------- durum ----------

let sunucu: { surec: UtilityProcess; gunluk: () => string[] } | null = null;
let kasitliDurdurma = false;
let port = 0;
let pencere: BrowserWindow | null = null;
/** Ana pencerenin yerel sunucu adresi (Git menüsü "Panel ana sayfası" için). */
let panelAdresi: string | null = null;
let hataPenceresi: BrowserWindow | null = null;
let kurulumPenceresi: BrowserWindow | null = null;
/** Açılışta (anahtar denetimi, güncelleme denetimi, sunucu beklemesi) görünen küçük pencere. */
let acilisPenceresi: BrowserWindow | null = null;
/** Hata ekranında günlükten çıkarılacak gizli değerler (son açılan sunucunun anahtarları). */
let gizliler: string[] = [];
let hataBilgisi: { mesaj: string; gunluk: string[] } = { mesaj: "", gunluk: [] };
let guncelleyici: AppUpdater | null = null;
let guncellemeHazir = false;
let guncellemeDurumu: SunucuAyari["guncelleme"] = "guncel";
let saatlik: NodeJS.Timeout | null = null;
let yedekSaati: NodeJS.Timeout | null = null;
/** Çalışan sunucunun /admin başlığı: günlük yedek indirmesi için, yalnızca bellekte. */
let panelYetkisi = "";
let yedekSuruyor = false;
/** Aynı arıza her saat bildirilmesin; başarılı yedek sıfırlar. */
let yedekHatasiBildirildi = false;
let cikiyor = false;
/** Pencereler arası geçişte (kurulum → panel, hata → panel) "tüm pencereler kapandı" çıkışı engellenir. */
let gecis = 0;

// ---------- sunucu ----------

const TEMEL_ORTAM = [
  "SystemRoot", "windir", "TEMP", "TMP", "PATH", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HOMEDRIVE", "HOMEPATH",
];

function temelOrtam(): Record<string, string> {
  const o: Record<string, string> = {};
  for (const k of TEMEL_ORTAM) {
    const v = process.env[k];
    if (v !== undefined) o[k] = v;
  }
  return o;
}

/** Açık "Telefonda göster" vekili (goster.ts); sunucu kapanınca o da kapanır. */
let gosterim: Gosterim | null = null;
/** Açılış sürerken ikinci istek ikinci bir bağlantı açmaz. */
let gosterimAciliyor = false;

function sunucuyuDurdur(): void {
  gosterim?.kapat();
  if (!sunucu) return;
  kasitliDurdurma = true;
  try {
    sunucu.surec.kill();
  } catch {
    // zaten kapanmış
  }
  sunucu = null;
}

function windowsKullanicisi(): string {
  try {
    return userInfo().username;
  } catch {
    return ""; // hesap adı okunamazsa kayıtta "Panel" yazar
  }
}

function eskiPort(dosya: string): number {
  try {
    const n = Number(readFileSync(dosya, "utf8"));
    return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : 0;
  } catch {
    return 0;
  }
}

/** Sunucuyu başlatır ve /admin 200 verene kadar bekler. Başarısızsa günlükle birlikte fırlatır. */
async function sunucuyuAc(a: Anahtarlar): Promise<string> {
  // Anahtar değişince eski süreç portu bırakmadan yenisi aranmasın.
  const eski = sunucu?.surec;
  const kapandi = eski && new Promise<void>((r) => eski.once("exit", () => r()));
  sunucuyuDurdur();
  if (kapandi) await Promise.race([kapandi, new Promise((r) => setTimeout(r, 3000))]);
  kasitliDurdurma = false;
  const yetki = rastgeleYetki();
  const portDosyasi = join(app.getPath("userData"), "port.txt");
  const kayitli = eskiPort(portDosyasi);
  port = await bosPortBul(kayitli);
  try {
    // Kayıtlı port bu kez doluysa kayıt durur: sonraki açılış ona döner.
    if (!kayitli) writeFileSync(portDosyasi, String(port));
  } catch {
    // yazılamazsa sonraki açılış başka port seçer
  }
  const ayar: SunucuAyari = {
    port,
    surum: app.getVersion(),
    ortam: ORTAM,
    siteUrl: YAPILANDIRMA.siteUrl,
    guncelleme: guncellemeDurumu,
    yetki,
    kullaniciAdi: windowsKullanicisi(),
  };
  const ortam = { ...temelOrtam(), ...sunucuOrtami(a, ayar) };
  const s = sunucuyuBaslat(sunucuKlasoru(), ortam);
  sunucu = s;
  const baslik = yetkiBasligi(yetki);
  const adres = `http://127.0.0.1:${port}`;
  gizliler = [a.supabaseServis, a.githubBelirteci, a.anthropic ?? "", yetki.parola, baslik];

  let erkenCikis: string | null = null;
  // Süreç beklerken kapanırsa bekleme 30 sn sürmez, hemen biter.
  let cikinca: (m: string) => void = () => {};
  const cikis = new Promise<never>((_, red) => {
    cikinca = (m) => red(new Error(m));
  });
  cikis.catch(() => {});
  s.surec.once("exit", (kod) => {
    cikinca(`Sunucu süreci kapandı (çıkış kodu ${kod}).`);
    if (sunucu?.surec !== s.surec) return;
    // Sunucu düştü: boşalan portu başka bir program alırsa telefon ona ulaşmasın.
    gosterim?.kapat();
    erkenCikis = `Sunucu süreci kapandı (çıkış kodu ${kod}).`;
    sunucu = null;
    if (!kasitliDurdurma && !cikiyor && !DUMAN && pencere) {
      hataGoster(erkenCikis, s.gunluk());
    }
  });

  try {
    await Promise.race([sunucuyuBekle(adres, baslik, BEKLEME_MS), cikis]);
  } catch (e) {
    const m = erkenCikis ?? (e instanceof Error ? e.message : String(e));
    const gunluk = s.gunluk();
    sunucuyuDurdur();
    throw Object.assign(new Error(m), { gunluk });
  }

  // Yalnızca yerel sunucuya giden isteklere yetki başlığı eklenir.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${adres}/*`] }, (d, geri) => {
    geri({ requestHeaders: { ...d.requestHeaders, Authorization: baslik } });
  });
  panelYetkisi = baslik;
  return adres;
}

// ---------- pencereler ----------

function guvenliHarici(url: string): void {
  try {
    const u = new URL(url);
    if (u.protocol === "http:" || u.protocol === "https:") void shell.openExternal(u.toString());
  } catch {
    // geçersiz adres: yok say
  }
}

/** Yerel dosya sayfaları (kurulum, hata): hiçbir gezinme ve yeni pencere yok. */
function sayfayiKilitle(w: BrowserWindow): void {
  w.webContents.on("will-navigate", (e, url) => {
    e.preventDefault();
    guvenliHarici(url);
  });
  w.webContents.setWindowOpenHandler(({ url }) => {
    guvenliHarici(url);
    return { action: "deny" };
  });
}

function anaPencereyiAc(adres: string): void {
  const icerde = (url: string) => yerelAdres(url, adres);
  if (!pencere || pencere.isDestroyed()) {
    pencere = new BrowserWindow({
      title: BASLIK,
      width: 1280,
      height: 800,
      minWidth: 1024,
      minHeight: 640,
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: join(__dirname, "panel", "preload.js"),
      },
    });
    pencere.on("page-title-updated", (e) => e.preventDefault());
    pencere.once("ready-to-show", () => {
      pencere?.show();
      acilisPenceresiniKapat();
    });
    pencere.on("closed", () => {
      pencere = null;
    });
  }
  const w = pencere;
  panelAdresi = adres;
  // Fare yan tuşları (Windows): geri/ileri.
  w.removeAllListeners("app-command");
  w.on("app-command", (_e, komut) => {
    if (komut === "browser-backward") gezin("geri");
    else if (komut === "browser-forward") gezin("ileri");
  });
  // Ürün/firma/demo sayfasında (panel menüsü yok) sol üste "Panele dön" düğmesi.
  const panelDugmesi = () => {
    const js = panelDisiSayfa(w.webContents.getURL(), adres) ? PANELE_DON_EKLE : PANELE_DON_KALDIR;
    w.webContents.executeJavaScript(js).catch(() => {});
  };
  w.webContents.removeAllListeners("did-finish-load");
  w.webContents.removeAllListeners("did-navigate-in-page");
  w.webContents.on("did-finish-load", panelDugmesi);
  w.webContents.on("did-navigate-in-page", panelDugmesi);
  w.webContents.removeAllListeners("will-navigate");
  w.webContents.removeAllListeners("will-redirect");
  const disaridaAc = (e: Electron.Event, url: string) => {
    if (icerde(url)) return;
    e.preventDefault();
    guvenliHarici(url);
  };
  w.webContents.on("will-navigate", disaridaAc);
  // Sunucu yönlendirmesi will-navigate'i tetiklemez (ör. ürün sayfasında "PDF": 302 → üreticinin sitesi).
  w.webContents.on("will-redirect", disaridaAc);
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (icerde(url)) void w.loadURL(url);
    else guvenliHarici(url);
    return { action: "deny" };
  });
  void w.loadURL(`${adres}${ACILIS_YOLU}`);
}

function hataGoster(mesaj: string, gunluk: string[]): void {
  hataBilgisi = { mesaj: gizle([mesaj], gizliler)[0], gunluk: gizle(gunluk.slice(-50), gizliler) };
  hataPenceresiniAc();
  acilisPenceresiniKapat();
  // Önce hata penceresi açılır, sonra panel kapanır: "tüm pencereler kapandı" çıkışı tetiklenmez.
  if (pencere && !pencere.isDestroyed()) pencere.destroy();
  pencere = null;
}

function hataPenceresiniAc(): void {
  if (hataPenceresi && !hataPenceresi.isDestroyed()) {
    hataPenceresi.webContents.reload();
    hataPenceresi.focus();
    return;
  }
  hataPenceresi = new BrowserWindow({
    title: BASLIK,
    width: 760,
    height: 620,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, "hata", "preload.js"),
    },
  });
  hataPenceresi.on("page-title-updated", (e) => e.preventDefault());
  sayfayiKilitle(hataPenceresi);
  hataPenceresi.on("closed", () => {
    hataPenceresi = null;
  });
  void hataPenceresi.loadFile(kaynak("hata", "hata.html"));
}

function hataPenceresiniKapat(): void {
  if (hataPenceresi && !hataPenceresi.isDestroyed()) hataPenceresi.destroy();
  hataPenceresi = null;
}

/** Tek satırlık bekleme penceresi (data: adresi, menüsüz, kilitli). */
function beklemePenceresi(baslik: string, metin: string): BrowserWindow {
  const w = new BrowserWindow({
    title: BASLIK,
    width: 420,
    height: 180,
    resizable: false,
    minimizable: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.setMenu(null);
  sayfayiKilitle(w);
  const html =
    `<!doctype html><meta charset="utf-8"><title>${baslik}</title>` +
    '<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;height:90vh;margin:0">' +
    `<p>${metin}</p></body>`;
  void w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  return w;
}

function acilisPenceresiniAc(): void {
  if (acilisPenceresi && !acilisPenceresi.isDestroyed()) return;
  const w = beklemePenceresi("Açılıyor…", `${BASLIK} açılıyor…`);
  acilisPenceresi = w;
  w.on("closed", () => {
    if (acilisPenceresi === w) acilisPenceresi = null;
  });
}

function acilisPenceresiniKapat(): void {
  if (acilisPenceresi && !acilisPenceresi.isDestroyed()) acilisPenceresi.destroy();
  acilisPenceresi = null;
}

// ---------- kurulum ----------

let kurulumBekleyen: ((a: Anahtarlar | null) => void) | null = null;
/** Kurulum ekranı açılırken gösterilecek alan hatası (açılışta kayıtlı anahtar reddedildiyse). */
let kurulumOnHata: KurulumMevcut["hata"];

function metin(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Boş alan = kayıtlıyı koru. İlk kurulumda Supabase ve GitHub zorunlu. */
function birlestir(gelen: unknown, kayitli: Anahtarlar | null): Anahtarlar | DogrulamaSonucu {
  const g = (gelen && typeof gelen === "object" ? gelen : {}) as Record<string, unknown>;
  const supabaseServis = metin(g.supabaseServis) || kayitli?.supabaseServis || "";
  const githubBelirteci = metin(g.githubBelirteci) || kayitli?.githubBelirteci || "";
  const anthropic = metin(g.anthropic) || kayitli?.anthropic || "";
  if (!supabaseServis) return { tamam: false, alan: "supabaseServis", mesaj: "Bu alan gerekli.", tur: "gecersiz" };
  if (!githubBelirteci) return { tamam: false, alan: "githubBelirteci", mesaj: "Bu alan gerekli.", tur: "gecersiz" };
  const a: Anahtarlar = { supabaseServis, githubBelirteci };
  if (anthropic) a.anthropic = anthropic;
  return a;
}

function kurulumKanallari(): void {
  ipcMain.handle(KANAL_MEVCUT, (e): KurulumMevcut => {
    if (e.sender !== kurulumPenceresi?.webContents) throw new Error("izin yok");
    const k = kasaAl().oku();
    const m: KurulumMevcut = { supabaseVar: !!k?.supabaseServis, githubVar: !!k?.githubBelirteci, anthropicVar: !!k?.anthropic };
    if (kurulumOnHata) m.hata = kurulumOnHata;
    return m;
  });
  ipcMain.handle(KANAL_KAYDET, async (e, gelen: unknown): Promise<DogrulamaSonucu> => {
    if (e.sender !== kurulumPenceresi?.webContents) throw new Error("izin yok");
    const b = birlestir(gelen, kasaAl().oku());
    if ("tamam" in b) return b;
    const sonuc = await anahtarDogrula(b, YAPILANDIRMA.supabaseUrl);
    if (!sonuc.tamam) return sonuc;
    kasaAl().yaz(b);
    const bekleyen = kurulumBekleyen;
    kurulumBekleyen = null;
    kurulumPenceresi?.destroy();
    kurulumPenceresi = null;
    bekleyen?.(b);
    return sonuc;
  });
}

/** Kurulum penceresini açar; kaydedilince anahtarları, kaydetmeden kapatılınca null döner. */
function kurulumAc(onHata?: KurulumMevcut["hata"]): Promise<Anahtarlar | null> {
  kurulumOnHata = onHata;
  if (kurulumPenceresi && !kurulumPenceresi.isDestroyed()) {
    kurulumPenceresi.focus();
    return new Promise((coz) => {
      const onceki = kurulumBekleyen;
      kurulumBekleyen = (a) => {
        onceki?.(a);
        coz(a);
      };
    });
  }
  return new Promise((coz) => {
    kurulumBekleyen = coz;
    const w = new BrowserWindow({
      title: BASLIK,
      width: 640,
      height: 760,
      resizable: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: join(__dirname, "kurulum", "preload.js"),
      },
    });
    kurulumPenceresi = w;
    w.on("page-title-updated", (e) => e.preventDefault());
    sayfayiKilitle(w);
    w.on("closed", () => {
      if (kurulumPenceresi === w) kurulumPenceresi = null;
      kurulumOnHata = undefined;
      const bekleyen = kurulumBekleyen;
      kurulumBekleyen = null;
      bekleyen?.(null);
    });
    void w.loadFile(kaynak("kurulum", "kurulum.html"));
  });
}

// ---------- güncelleme ----------

function bildir(govde: string): void {
  if (Notification.isSupported()) new Notification({ title: BASLIK, body: govde }).show();
}

function zamanAsimi<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((coz, red) => {
    const t = setTimeout(() => red(new Error(`Güncelleme denetimi ${ms / 1000} sn içinde bitmedi`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        coz(v);
      },
      (e) => {
        clearTimeout(t);
        red(e);
      },
    );
  });
}

/** En yeni sürümü sorar. Paketlenmemiş geliştirme çalışmasında electron-updater denetlemez (null). */
async function enYeniSurum(): Promise<{ enYeni: string | null; hata: boolean }> {
  if (!guncelleyici) return { enYeni: null, hata: false };
  try {
    const r = await zamanAsimi(guncelleyici.checkForUpdates(), GUNCELLEME_ZAMAN_ASIMI_MS);
    return { enYeni: r?.updateInfo?.version ?? null, hata: false };
  } catch {
    return { enYeni: null, hata: true };
  }
}

const iptalJetonu = () => new CancellationToken();

/** Kurulum sessizdir: pencereler kapanır, uygulama kurulum bitince açılır. Arada ne olduğunu bildirim söyler. */
function guncellemeyiKur(u: AppUpdater): void {
  bildir("Güncelleme kuruluyor. Uygulama birazdan kendiliğinden açılır; Windows izin isterse Evet deyin.");
  cikiyor = true;
  sunucuyuDurdur();
  kurVeYenidenAc(u);
}

/** Açılışta denetler. true dönerse uygulama güncelleme için kapanıyordur. */
async function acilisGuncellemesi(): Promise<boolean> {
  const d = await enYeniSurum();
  const karar = guncellemeKarari({ mevcut: app.getVersion(), ...d });
  if (karar === "uyariylaBaslat") {
    guncellemeDurumu = "denetlenemedi";
    bildir("Güncelleme denetlenemedi");
    return false;
  }
  guncellemeDurumu = "guncel";
  if (karar === "baslat" || !guncelleyici) return false;

  // Açılış penceresi yerine güncelleme penceresi (geçişte çıkışı calistir'daki `gecis` engeller).
  acilisPenceresiniKapat();
  const bekleme = beklemePenceresi("Güncelleniyor…", "Güncelleniyor… Uygulama birazdan yeniden açılacak.");
  try {
    await indir(guncelleyici, iptalJetonu());
    guncellemeyiKur(guncelleyici);
    return true;
  } catch {
    // İndirme başarısız: eski sürümle uyarıyla devam.
    acilisPenceresiniAc();
    bekleme.destroy();
    guncellemeDurumu = "denetlenemedi";
    bildir("Güncelleme denetlenemedi");
    return false;
  }
}

/** İndirme başarısızsa false (saatlik denetimde sessizce, bir sonraki saatte yeniden denenir). */
async function saatlikDenetim(): Promise<boolean> {
  if (!guncelleyici || guncellemeHazir) return true;
  const d = await enYeniSurum();
  if (guncellemeKarari({ mevcut: app.getVersion(), ...d }) !== "guncelle") return true;
  try {
    await indir(guncelleyici, iptalJetonu());
    guncellemeHazir = true;
    menuyuKur();
    bildir("Yeni sürüm hazır — yeniden başlatın");
    return true;
  } catch {
    return false;
  }
}

function elleDenetle(): void {
  void (async () => {
    if (!guncelleyici) {
      bildir("Geliştirme çalışmasında güncelleme denetlenmez.");
      return;
    }
    const d = await enYeniSurum();
    if (d.hata) return bildir("Güncelleme denetlenemedi");
    if (guncellemeKarari({ mevcut: app.getVersion(), ...d }) !== "guncelle") return bildir("Uygulama güncel.");
    if (guncellemeHazir) return bildir("Yeni sürüm hazır — yeniden başlatın");
    bildir("Yeni sürüm indiriliyor…");
    if (!(await saatlikDenetim())) bildir("Güncelleme indirilemedi. Yeniden deneyin ya da uygulamayı kapatıp açın.");
  })();
}

// ---------- yedek ----------

/** Belgeler klasörü bulut eşitlemesine açık olabilir (OneDrive); yedek müşteri kılavuzu taşır, uygulamanın kendi klasöründe durur. */
const yedekKlasoru = () => join(app.getPath("userData"), "yedekler", ORTAM);

async function yedekle(elle: boolean): Promise<void> {
  if (yedekSuruyor || !sunucu || !panelAdresi) {
    if (elle) bildir(yedekSuruyor ? "Yedek zaten alınıyor." : "Panel açık değil; yedek alınamadı.");
    return;
  }
  yedekSuruyor = true;
  try {
    if (!elle && !(await yedekGerekli(yedekKlasoru()))) return;
    if (elle) bildir("Yedek alınıyor…");
    const { eksikDosya, neden } = await yedekAl({ adres: panelAdresi, yetki: panelYetkisi, klasor: yedekKlasoru() });
    yedekHatasiBildirildi = false;
    if (eksikDosya > 0) bildir(`Yedek alındı ama ${eksikDosya} dosya yedekte yok: ${neden || "nedeni bildirilmedi"}.`);
    else if (elle) bildir("Yedek alındı. Uygulama menüsünden yedek klasörünü açabilirsiniz.");
  } catch {
    if (elle || !yedekHatasiBildirildi) bildir(elle ? "Yedek alınamadı. Yeniden deneyin." : "Günlük yedek alınamadı; saatte bir yeniden denenecek.");
    if (!elle) yedekHatasiBildirildi = true;
  } finally {
    yedekSuruyor = false;
  }
}

async function yedekKlasorunuAc(): Promise<void> {
  mkdirSync(yedekKlasoru(), { recursive: true });
  if (await shell.openPath(yedekKlasoru())) bildir("Yedek klasörü açılamadı.");
}

// ---------- menü ----------

/** Ana pencerede geri/ileri ya da panel ana sayfası (ürün sayfasından çıkış yolu). */
function gezin(yon: "geri" | "ileri" | "panel"): void {
  const w = pencere;
  if (!w || w.isDestroyed()) return;
  const g = w.webContents.navigationHistory;
  if (yon === "geri") {
    if (g.canGoBack()) g.goBack();
  } else if (yon === "ileri") {
    if (g.canGoForward()) g.goForward();
  } else if (panelAdresi) {
    void w.loadURL(`${panelAdresi}${ACILIS_YOLU}`);
  }
}

function menuyuKur(): void {
  const uygulama: MenuItemConstructorOptions[] = [
    { label: "Anahtarları değiştir", click: () => void anahtarlariDegistir() },
    { label: "Güncellemeyi denetle", click: elleDenetle },
    { type: "separator" },
    { label: "Şimdi yedek al", click: () => void yedekle(true) },
    { label: `Yedek klasörünü aç (son ${SAKLANAN} yedek)`, click: () => void yedekKlasorunuAc() },
  ];
  if (guncellemeHazir) {
    uygulama.push({
      label: "Yeniden başlat ve güncelle",
      click: () => {
        if (guncelleyici) guncellemeyiKur(guncelleyici);
      },
    });
  }
  uygulama.push({ type: "separator" }, { role: "quit", label: "Çıkış" });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "Uygulama", submenu: uygulama },
      {
        label: "Git",
        submenu: [
          { label: "Geri", accelerator: "Alt+Left", click: () => gezin("geri") },
          { label: "İleri", accelerator: "Alt+Right", click: () => gezin("ileri") },
          // Sayfa durumunu (ör. sohbet geçmişi) sıfırlar; Görünüm menüsündeki Ctrl+R ile aynı iş, F5 tuşuyla.
          { role: "reload", label: "Yenile", accelerator: "F5" },
          { type: "separator" },
          { label: "Panel ana sayfası", accelerator: "Alt+Home", click: () => gezin("panel") },
        ],
      },
      { role: "editMenu", label: "Düzen" },
      { role: "viewMenu", label: "Görünüm" },
    ]),
  );
}

// ---------- akış ----------

async function sunucuVePencere(a: Anahtarlar): Promise<void> {
  gecis++;
  try {
    const adres = await sunucuyuAc(a);
    anaPencereyiAc(adres);
    hataPenceresiniKapat();
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    const gunluk = (e as { gunluk?: string[] }).gunluk ?? [];
    hataGoster(m, gunluk);
  } finally {
    gecis--;
  }
}

async function anahtarlariDegistir(): Promise<void> {
  gecis++;
  try {
    const a = await kurulumAc();
    if (a) await sunucuVePencere(a); // null: vazgeçildi; çalışan sunucu aynen sürer
  } finally {
    gecis--;
  }
  if (BrowserWindow.getAllWindows().length === 0) app.quit();
}

function hataKanallari(): void {
  ipcMain.handle(KANAL_HATA_BILGI, (e) => {
    if (e.sender !== hataPenceresi?.webContents) throw new Error("izin yok");
    return hataBilgisi;
  });
  ipcMain.handle(KANAL_HATA_YENIDEN, (e) => {
    if (e.sender !== hataPenceresi?.webContents) throw new Error("izin yok");
    const a = kasaAl().oku();
    if (!a) return void anahtarlariDegistir();
    void sunucuVePencere(a);
  });
  ipcMain.handle(KANAL_HATA_ANAHTAR, (e) => {
    if (e.sender !== hataPenceresi?.webContents) throw new Error("izin yok");
    void anahtarlariDegistir();
  });
}

/** Panel: tamamlanan kılavuz çevirisini gizli pencerede açıp A4 PDF'e döker (Arapça dahil tarayıcının kendi dizgisi). */
function panelKanallari(): void {
  let wordSuruyor: Promise<unknown> = Promise.resolve();
  ipcMain.handle(KANAL_PANEL_WORD, (e, docx: unknown): Promise<WordSonucu> => {
    // Köprü ürün/demo sayfasında da vardır: yalnızca panel sayfası çevirebilir.
    const yol = pencere && !pencere.isDestroyed() ? new URL(pencere.webContents.getURL()).pathname : "";
    if (e.sender !== pencere?.webContents || !yol.startsWith("/admin/kurulum/")) throw new Error("izin yok");
    if (!(docx instanceof Uint8Array)) throw new Error("geçersiz belge");
    // Sırayla: aynı anda iki Word açılmaz.
    const is = wordSuruyor.then(() => wordPdf(docx));
    wordSuruyor = is.catch(() => undefined);
    return is;
  });
  ipcMain.handle(KANAL_PANEL_GOSTER, async (e, istenen: unknown): Promise<{ kok: string; bitis: number } | { neden: string } | null> => {
    const yol = pencere && !pencere.isDestroyed() ? new URL(pencere.webContents.getURL()).pathname : "";
    if (e.sender !== pencere?.webContents || yol !== "/admin/goster") throw new Error("izin yok");
    if (istenen === "kapat") gosterim?.kapat();
    if (istenen === "ac" && !gosterim && !gosterimAciliyor) {
      const hedef = sunucu;
      if (!hedef) return { neden: "Uygulama sunucusu çalışmıyor." };
      const ip = yerelIp(networkInterfaces());
      if (!ip) return { neden: "Bu bilgisayar bir Wi-Fi ya da yerel ağa bağlı değil." };
      gosterimAciliyor = true;
      try {
        const g = await gosterimAc(ip, port, () => {
          gosterim = null;
        });
        gosterim = g;
        // Açılırken sunucu kapandıysa bağlantı da kapanır.
        if (sunucu !== hedef) g.kapat();
      } catch {
        return { neden: "Yerel ağda bağlantı açılamadı." };
      } finally {
        gosterimAciliyor = false;
      }
    }
    return gosterim ? { kok: gosterim.kok, bitis: gosterim.bitis } : null;
  });
  ipcMain.handle(KANAL_PANEL_PDF, async (e, yol: unknown) => {
    if (e.sender !== pencere?.webContents || !panelAdresi) throw new Error("izin yok");
    if (!pdfYolu(yol)) throw new Error("geçersiz yol");
    const w = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false } });
    try {
      let durum = 0;
      w.webContents.on("did-navigate", (_o, _u, kod) => void (durum = kod));
      await w.loadURL(`${panelAdresi}${yol}`);
      if (durum !== 200) throw new Error("çeviri hazır değil");
      return await w.webContents.printToPDF({ pageSize: "A4", preferCSSPageSize: true, printBackground: true, generateTaggedPDF: true, generateDocumentOutline: true });
    } finally {
      w.destroy();
    }
  });
}

async function calistir(): Promise<void> {
  kurulumKanallari();
  hataKanallari();
  panelKanallari();
  menuyuKur();
  gecis++;
  try {
    await acilisAkisi();
  } finally {
    gecis--;
  }
  if (!cikiyor && BrowserWindow.getAllWindows().length === 0) app.quit();
}

async function acilisAkisi(): Promise<void> {
  let a = kasaAl().oku();
  if (!a) {
    a = await kurulumAc();
    if (!a) return; // kurulum kaydedilmeden kapatıldı
  } else {
    // Doğrulama, güncelleme ve sunucu beklemesi sürerken bir şey görünsün (geçişte çıkışı `gecis` engeller).
    acilisPenceresiniAc();
    // Kayıtlı anahtarlar dönmüş/süresi dolmuş olabilir: sunucu ve güncelleyiciden önce denetle.
    const sonuc = await anahtarDogrula(a, YAPILANDIRMA.supabaseUrl);
    const karar = acilisKarari(sonuc);
    if (karar === "kurulum" && !sonuc.tamam) {
      // Kaydet, yeni anahtarları zaten doğrular; vazgeçilirse başlatılmaz.
      acilisPenceresiniKapat();
      a = await kurulumAc({ alan: sonuc.alan, mesaj: sonuc.mesaj });
      if (!a) return;
    } else if (karar === "uyariylaBaslat" && !sonuc.tamam) {
      bildir(`Anahtarlar doğrulanamadı: ${sonuc.mesaj}`);
    }
  }

  acilisPenceresiniAc();
  if (app.isPackaged) guncelleyici = guncelleyiciKur(a.githubBelirteci, ORTAM);
  if (await acilisGuncellemesi()) return;

  await sunucuVePencere(a);

  // Açılış yavaşlamasın: ilk denetim bir dakika sonra. Bilgisayar gece açık kalsa da her gün yedek alınır.
  yedekSaati = setTimeout(() => {
    void yedekle(false);
    yedekSaati = setInterval(() => void yedekle(false), SAATLIK_MS);
  }, 60_000);

  if (guncelleyici) {
    saatlik = setInterval(() => void saatlikDenetim(), SAATLIK_MS);
  }
}

/** --duman-testi: pencere, kurulum ve güncelleme yok; sahte anahtarlarla sunucu açılıyor mu? */
async function dumanTesti(): Promise<void> {
  try {
    const adres = await sunucuyuAc({ supabaseServis: "duman", githubBelirteci: "duman" });
    process.stdout.write(`DUMAN TAMAM ${new URL(adres).port}\n`);
    sunucuyuDurdur();
    app.exit(0);
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    const gunluk = (e as { gunluk?: string[] }).gunluk ?? [];
    process.stdout.write(`DUMAN HATA ${m}\n${gunluk.slice(-50).join("\n")}\n`);
    sunucuyuDurdur();
    app.exit(1);
  }
}

// ---------- giriş ----------

if (!DUMAN && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    // Açılışta panel gizliyken açılış penceresi öne gelir.
    const adaylar = [pencere, hataPenceresi, kurulumPenceresi, acilisPenceresi].filter(
      (p): p is BrowserWindow => !!p && !p.isDestroyed(),
    );
    const w = adaylar.find((p) => p.isVisible() || p.isMinimized()) ?? adaylar[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    }
  });

  app.on("window-all-closed", () => {
    if (DUMAN) return;
    // Kurulum penceresi kayıttan sonra kapanırken ana pencere henüz açılmamış olabilir.
    if (gecis > 0) return;
    app.quit();
  });

  app.on("before-quit", () => {
    cikiyor = true;
  });

  app.on("will-quit", () => {
    if (saatlik) clearInterval(saatlik);
    if (yedekSaati) clearTimeout(yedekSaati);
    sunucuyuDurdur();
  });

  void app.whenReady().then(() => (DUMAN ? dumanTesti() : calistir()));
}
