/* Sahip: A. Çevrimdışı kılavuz hizmet çalışanı (service worker).
 *
 * Amaç: arıza atölyede çekim olmayan yerde olur. Ürün sayfası, tek dosyalık HTML kılavuz ve güvenlik föyü
 * cihaza kaydedilir; bağlantı yokken açılır. Asistan (/api/chat) bilerek önbelleğe alınmaz: cevap uydurmaz,
 * çevrimdışıyken servise yönlendirir.
 *
 * Kurallar (değişmez):
 *  - Yalnızca şu adresler: /p/<slug> (sayfa), /api/export?format=html|json|guvenlik (kılavuz, sayfa içi okuyucu, föy), /_next/static/ (derleme dosyaları).
 *  - /admin, /api/chat, /api/track, /onay, POST, Authorization başlıklı ve Range istekleri asla dokunulmaz.
 *  - Çevrimiçiyken ağ önceliklidir (revizyon güncel kalır); önbellek yalnızca ağ yokken, 4 sn'de cevap gelmezse ya da
 *    sunucu 5xx dönerse devreye girer.
 *  - Önbelleğe yazmayı sayfa ister (mesaj): kaydedilen adres listesi doğrulanır, yalnızca yukarıdaki türler yazılır.
 *  - Kişisel veri saklanmaz; önbellekte yalnızca herkese açık kılavuz içeriği vardır.
 *  - Kayıttan verilen kılavuz/föy üstte "cihazdaki kayıt, güncel revizyon olmayabilir" notu taşır: föy basılıp makineye
 *    asılabilir; eski revizyon işaretsiz kalmamalı.
 *
 * Test: Node'da `require` ile yüklenir (olustur); tarayıcıda `module` yoktur.
 */
"use strict";

const SURUM = "1";
const SAYFA_ONBELLEK = "aum-sayfa-" + SURUM;
const VARLIK_ONBELLEK = "aum-varlik-" + SURUM;
const ONEK = "aum-";
const SAYFA_SINIRI = 40;
const VARLIK_SINIRI = 250;
const AG_ZAMAN_ASIMI = 4000;
const MESAJ_URL_SINIRI = 120;

const URUN_YOLU = /^\/p\/[a-z0-9][a-z0-9-]{0,79}\/?$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const DIL = /^[a-z]{2}$/;

/** Adresin türü: "sayfa" | "export" | "varlik" | null (dokunulmaz). */
function dosyaTuru(u) {
  if (u.pathname.indexOf("/_next/static/") === 0) return "varlik";
  if (URUN_YOLU.test(u.pathname)) return "sayfa";
  if (u.pathname === "/api/export") {
    const p = u.searchParams;
    const bicim = p.get("format");
    if ((bicim === "html" || bicim === "json" || bicim === "guvenlik") && SLUG.test(p.get("slug") || "") && DIL.test(p.get("locale") || "")) {
      return "export";
    }
  }
  return null;
}

/**
 * İstek önbellek kuralına girer mi? `istek`: { url, method, mode, yetkili, aralik }. Girmiyorsa null.
 * Sayfa yalnızca gezinme isteğinde (RSC/prefetch istekleri değil).
 */
function sinif(istek, kok) {
  if (istek.method !== "GET" || istek.yetkili || istek.aralik) return null;
  let u;
  try {
    u = new URL(istek.url);
  } catch {
    return null;
  }
  if (u.origin !== kok) return null;
  const tur = dosyaTuru(u);
  if (tur === "sayfa" && (istek.mode !== "navigate" || u.searchParams.has("_rsc"))) return null;
  return tur;
}

/**
 * Sayfa kaydının anahtarı: yol + (varsa) seçilen dil. İzleme parametreleri (?utm=...) ve sekme atılır; her dil ayrı kaydedilir.
 */
function sayfaAnahtari(adres) {
  const u = new URL(adres);
  const dil = u.searchParams.get("dil");
  return u.origin + u.pathname + (dil && DIL.test(dil) ? "?dil=" + dil : "");
}

function cevrimdisiYanit() {
  const html =
    '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex"><title>Çevrimdışı / Offline</title>' +
    '<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;line-height:1.5">' +
    "<h1>Çevrimdışısınız</h1><p>Bu sayfa bu cihaza kaydedilmemiş. İnternete bağlanınca bir kez açın; kılavuz bu cihaza kaydedilir.</p>" +
    '<div lang="en"><h2>You are offline</h2><p>This page is not saved on this device. Open it once while online and the manual will be saved here.</p></div>' +
    '<div lang="de"><h2>Sie sind offline</h2><p>Diese Seite ist auf diesem Gerät nicht gespeichert. Öffnen Sie sie einmal mit Internetverbindung, dann wird die Anleitung hier gespeichert.</p></div>' +
    '<div lang="fr"><h2>Vous êtes hors ligne</h2><p>Cette page n’est pas enregistrée sur cet appareil. Ouvrez-la une fois en étant connecté : la notice sera enregistrée ici.</p></div>' +
    '<div lang="it"><h2>È offline</h2><p>Questa pagina non è salvata su questo dispositivo. La apra una volta con la connessione attiva: il manuale verrà salvato qui.</p></div>' +
    '<div lang="es"><h2>No tiene conexión</h2><p>Esta página no está guardada en este dispositivo. Ábrala una vez con conexión y el manual se guardará aquí.</p></div>' +
    '<div lang="ar" dir="rtl"><h2>أنت غير متصل بالإنترنت</h2><p>هذه الصفحة غير محفوظة على هذا الجهاز. افتحها مرة واحدة أثناء الاتصال وسيُحفظ الدليل هنا.</p></div></body></html>';
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const KAYIT_NOTU = {
  tr: "Bu kopya cihazınızda kayıtlı olduğu ve sunucuya ulaşılamadığı bir sırada açıldığı için güncel revizyon olmayabilir. Basmadan ya da talimatları uygulamadan önce revizyonu ürün sayfasındakiyle karşılaştırın. Farklıysa bu kopyayı kullanmayın.",
  en: "This copy was opened from your device while the server could not be reached, so it may not be the current revision. Before printing or following it, compare the revision with the one on the product page. If they differ, do not use this copy.",
  de: "Diese Kopie wurde von Ihrem Gerät geöffnet, während der Server nicht erreichbar war. Sie ist daher möglicherweise nicht die aktuelle Revision. Vergleichen Sie vor dem Drucken oder Befolgen die Revision mit der auf der Produktseite. Weicht sie ab, verwenden Sie diese Kopie nicht.",
  fr: "Cette copie a été ouverte depuis votre appareil alors que le serveur était injoignable ; ce n’est peut-être pas la révision en vigueur. Avant de l’imprimer ou de la suivre, comparez la révision avec celle de la page du produit. Si elles diffèrent, n’utilisez pas cette copie.",
  it: "Questa copia è stata aperta dal dispositivo mentre il server non era raggiungibile: potrebbe non essere la revisione attuale. Prima di stamparla o di seguirla, confronti la revisione con quella nella pagina del prodotto. Se sono diverse, non usi questa copia.",
  es: "Esta copia se ha abierto desde su dispositivo mientras no se podía acceder al servidor; puede que no sea la revisión vigente. Antes de imprimirla o seguirla, compare la revisión con la de la página del producto. Si son distintas, no use esta copia.",
  ar: "فُتحت هذه النسخة من جهازك أثناء تعذّر الوصول إلى الخادم، لذلك قد لا تكون المراجعة الحالية. قبل طباعتها أو اتباعها، قارن المراجعة بالمراجعة الموجودة في صفحة المنتج. إذا اختلفتا، فلا تستخدم هذه النسخة.",
};

/**
 * Kayıttan verilen kılavuz/föy HTML'inin <body>'sinin hemen başına belgenin dilinde not ekler. HTML değilse ya da
 * <body> bulunamazsa kayıt olduğu gibi döner.
 */
async function kayitNotuEkle(kayit) {
  if ((kayit.headers.get("content-type") || "").indexOf("text/html") === -1) return kayit;
  const metin = await kayit.clone().text();
  const govde = /<body[^>]*>/i.exec(metin);
  if (!govde) return kayit;
  const dil = (/<html[^>]*\slang="([a-z]{2})"/i.exec(metin) || [])[1];
  const notDili = KAYIT_NOTU[dil] ? dil : "en";
  const not = KAYIT_NOTU[notDili];
  const ek =
    '<p role="note" data-cihaz-kaydi lang="' +
    notDili +
    (notDili === "ar" ? '" dir="rtl' : "") +
    '" style="margin:0 0 1rem;padding:.6rem .8rem;border:2px solid #b45309;background:#fffbeb;color:#78350f;font-weight:600">' +
    not +
    "</p>";
  const son = govde.index + govde[0].length;
  const basliklar = new Headers(kayit.headers);
  basliklar.delete("content-length");
  return new Response(metin.slice(0, son) + ek + metin.slice(son), { status: kayit.status, statusText: kayit.statusText, headers: basliklar });
}

/** Ortam enjekte edilir (test): { fetch, caches, kok }. */
function olustur(ortam) {
  const { caches, kok } = ortam;
  const ag = ortam.fetch;

  async function kirp(onbellek, sinir) {
    const anahtarlar = await onbellek.keys();
    for (let i = 0; i < anahtarlar.length - sinir; i++) await onbellek.delete(anahtarlar[i]);
  }

  function agiDene(istek, ms) {
    return new Promise(function (coz, red) {
      let bitti = false;
      const t = setTimeout(function () {
        if (!bitti) {
          bitti = true;
          red(new Error("zaman-asimi"));
        }
      }, ms);
      ag(istek).then(
        function (r) {
          if (!bitti) {
            bitti = true;
            clearTimeout(t);
            coz(r);
          }
        },
        function (e) {
          if (!bitti) {
            bitti = true;
            clearTimeout(t);
            red(e);
          }
        },
      );
    });
  }

  /** Kayıttan cevap: kılavuz/föy işaretlenir (sayfanın kendi çevrimdışı çubuğu var). */
  function kayittan(kayit, tur) {
    return tur === "export" ? kayitNotuEkle(kayit) : kayit;
  }

  /** İsteğe cevap: varlık önce önbellek; sayfa/export önce ağ (önbellek yalnızca ağ yokken). */
  async function yanitla(istek, tur) {
    if (tur === "varlik") {
      const c = await caches.open(VARLIK_ONBELLEK);
      const kayit = await c.match(istek.url, { ignoreVary: true });
      if (kayit) return kayit;
      const yanit = await ag(istek);
      if (yanit && yanit.ok && yanit.status === 200) {
        await c.put(istek.url, yanit.clone());
        await kirp(c, VARLIK_SINIRI);
      }
      return yanit;
    }
    const c = await caches.open(SAYFA_ONBELLEK);
    // Sayfada önce seçilen dilin kaydı, yoksa aynı ürünün başka dildeki kaydı (hiç açılmamasından iyi); export'ta tam adres.
    const kayit =
      tur === "sayfa"
        ? (await c.match(sayfaAnahtari(istek.url), { ignoreVary: true })) || (await c.match(istek.url, { ignoreVary: true, ignoreSearch: true }))
        : await c.match(istek.url, { ignoreVary: true });
    try {
      const yanit = kayit ? await agiDene(istek, AG_ZAMAN_ASIMI) : await ag(istek);
      // Sunucu ayakta ama hata veriyor (5xx; örn. veritabanı zaman aşımında /api/export 503): cihazdaki kayıt hata
      // sayfasından iyidir. 4xx (ürün kaldırıldı, hız sınırı) sunucunun kararıdır, kayda düşülmez.
      if (kayit && yanit && yanit.status >= 500) return kayittan(kayit, tur);
      return yanit;
    } catch {
      return kayit ? kayittan(kayit, tur) : cevrimdisiYanit();
    }
  }

  /**
   * Sayfanın istediği adresleri doğrulayıp önbelleğe yazar. { sayfa: bu sayfa kaydedildi mi, kilavuz: istenen bütün
   * kılavuz/föy adresleri kaydedildi mi, sayi: kaydedilen }. "Kaydedildi" notu ikisi de doğruysa gösterilir.
   */
  async function onbellegeAl(adresler, sayfaAdresi) {
    const liste = adresler.slice(0, MESAJ_URL_SINIRI);
    let sayi = 0;
    let sayfa = false;
    let exportIstenen = 0;
    let exportKaydedilen = 0;
    await Promise.all(
      liste.map(async function (ham) {
        let u;
        try {
          u = new URL(String(ham), kok);
        } catch {
          return;
        }
        if (u.origin !== kok) return;
        const tur = dosyaTuru(u);
        if (!tur) return;
        u.hash = "";
        if (tur === "sayfa") u = new URL(sayfaAnahtari(u.href));
        if (tur === "export") exportIstenen++;
        const c = await caches.open(tur === "varlik" ? VARLIK_ONBELLEK : SAYFA_ONBELLEK);
        const eldeki = tur === "varlik" ? await c.match(u.href, { ignoreVary: true }) : undefined;
        if (eldeki) {
          // Hâlâ kullanılan dosya en yeniye taşınır: kırpma ekleme sırasıyla siler; dokunulmasaydı sayfanın her
          // dağıtımda değişmeyen dosyaları (çatı, CSS) en eski sayılıp silinir, çevrimdışı açılış bozulurdu.
          await c.delete(u.href);
          await c.put(u.href, eldeki);
          sayi++;
          return;
        }
        try {
          const r = await ag(u.href, {
            credentials: "same-origin",
            cache: "no-store",
            headers: tur === "varlik" ? undefined : { Accept: tur === "sayfa" ? "text/html" : "text/html,*/*" },
          });
          if (r && r.ok && r.status === 200) {
            await c.delete(u.href); // yeniden yazılan kayıt en yeniye taşınır (kırpma en eskiyi siler)
            await c.put(u.href, r);
            sayi++;
            if (tur === "export") exportKaydedilen++;
            if (tur === "sayfa" && sayfaAdresi && new URL(sayfaAdresi, kok).pathname === u.pathname) sayfa = true;
          }
        } catch {
          /* ağ yok: sessiz */
        }
      }),
    );
    await kirp(await caches.open(SAYFA_ONBELLEK), SAYFA_SINIRI);
    await kirp(await caches.open(VARLIK_ONBELLEK), VARLIK_SINIRI);
    return { sayfa: sayfa, kilavuz: exportKaydedilen === exportIstenen, sayi: sayi };
  }

  /** Eski sürüm önbelleklerini siler (yalnızca bizim önekli olanlar). */
  async function eskiyiTemizle() {
    const adlar = await caches.keys();
    await Promise.all(
      adlar
        .filter(function (a) {
          return a.indexOf(ONEK) === 0 && a !== SAYFA_ONBELLEK && a !== VARLIK_ONBELLEK;
        })
        .map(function (a) {
          return caches.delete(a);
        }),
    );
  }

  return { yanitla: yanitla, onbellegeAl: onbellegeAl, eskiyiTemizle: eskiyiTemizle };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { olustur, sinif, dosyaTuru, cevrimdisiYanit, SAYFA_ONBELLEK, VARLIK_ONBELLEK, AG_ZAMAN_ASIMI };
}

// Hizmet çalışanı bağlamı: pencere yok, self var.
if (typeof self !== "undefined" && typeof window === "undefined" && typeof self.addEventListener === "function") {
  const k = olustur({
    fetch: function (a, b) {
      return self.fetch(a, b);
    },
    caches: self.caches,
    kok: self.location.origin,
  });
  self.addEventListener("install", function () {
    self.skipWaiting();
  });
  self.addEventListener("activate", function (e) {
    e.waitUntil(k.eskiyiTemizle().then(function () {
      return self.clients.claim();
    }));
  });
  self.addEventListener("fetch", function (e) {
    const r = e.request;
    const tur = sinif(
      {
        url: r.url,
        method: r.method,
        mode: r.mode,
        yetkili: r.headers.has("authorization"),
        aralik: r.headers.has("range"),
      },
      self.location.origin,
    );
    if (!tur) return;
    e.respondWith(
      k.yanitla(r, tur).catch(function () {
        return tur === "varlik" ? Response.error() : cevrimdisiYanit();
      }),
    );
  });
  self.addEventListener("message", function (e) {
    const d = e.data;
    if (!d || d.tip !== "onbellege-al" || !Array.isArray(d.adresler)) return;
    const kaynak = e.source;
    e.waitUntil(
      k.onbellegeAl(d.adresler, typeof d.sayfa === "string" ? d.sayfa : "").then(function (s) {
        if (kaynak && typeof kaynak.postMessage === "function") kaynak.postMessage({ tip: "onbellek-tamam", sayfa: s.sayfa, kilavuz: s.kilavuz, sayi: s.sayi });
      }),
    );
  });
}
