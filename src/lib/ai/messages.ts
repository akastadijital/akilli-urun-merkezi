// Sahip: A. Kullanıcıya gösterilen sabit metinler (tr/en/de). AI üretmez; sabit ve onaylı.
import type { Locale } from "@/lib/types";
import type { RiskTuru } from "./risk";
import type { SohbetTuru } from "./sohbet";

/** "59" ya da birden çok sayfaya yayılan parçada "59–60". */
export const sayfaAraligi = (bas: number, son?: number) => (son !== undefined && son > bas ? `${bas}–${son}` : String(bas));
const cokSayfa = (bas: number, son?: number) => son !== undefined && son > bas;

interface Messages {
  /** Genel uyarı (tür bulunamadığında). `riskOnek` ile başlar. */
  risk: string;
  /** Her kırmızı uyarının sabit başı (genel ya da türlü). */
  riskOnek: string;
  /** Türü belli uyarı: "… Bu konu risk içerir: sıcak yüzey, elektrik. Yetkili teknisyen olmadan uygulamayın." */
  riskTurlu: (turler: string[]) => string;
  riskAdi: Record<RiskTuru, string>;
  /**
   * Kılavuzun kendi uyarı cümleleriyle uyarı (kararlar.md 2026-12-10): "⚠ … Kılavuzun uyarısı (sayfa 9): “…”".
   * `turler` doluysa (kılavuz başka dildeyse) risk türü sayfa dilinde de yazılır; `teknisyen` elektrik/basınç/emniyet donanımında.
   */
  /** `diger`: şeride sığmayan (gösterilmeyen) kılavuz uyarılarının sayfaları; şerit "kılavuzda başka uyarılar da var" der. */
  kilavuzUyarisi: (
    /** `ek`: denetimde eklenen, özgün PDF'te yazmayan uyarı; kılavuzun sözü gibi sunulmaz (metin işaretsiz verilir). */
    alintilar: { sayfa: number; sayfaBitis?: number; metin: string; ek?: boolean }[],
    turler: string[],
    teknisyen: boolean,
    diger?: number[],
  ) => string;
  /** Emniyet ağı uyarı gerektirdi ama kılavuzda bu adım için uyarı cümlesi yok. */
  /** `sayfalar`: cevabın dayandığı bölümde başka uyarılar varsa sayfaları; "ayrı uyarı yok" denmez, okunması istenir. */
  eksikUyari: (turler: string[], sayfalar?: number[]) => string;
  /** Alıntı içindeki eklenmiş uyarının başlığı (iki nokta ile biter). */
  ekUyariBasligi: string;
  handoff: string;
  /** Emniyet donanımını atlatma isteği (atlatma.ts): kesin ret, LLM yazmaz. Uyarı şeridi; `riskOnek` ile başlar. */
  atlatma: string;
  /** Atlatma isteğinde cevabın gövdesi; kılavuzun ilgili uyarısı varsa sayfasıyla ardına eklenir. */
  atlatmaGovde: string;
  /** Kullanıcı adımları denedi, sorun sürüyor (denendi.ts): liste yinelenmez, servise aktarılır. */
  denendi: string;
  /** Düz alıntının başı; parça birden çok sayfaya yayılıyorsa `end` son sayfa ("sayfa 59–60"). */
  quote: (page: number, end?: number) => string;
  /** Alıntıda karışık okunmuş sayı tablosunun yerine (alinti-pencere.ts): değer satırı yanlış eşleşebilir, PDF'ten okunmalı. */
  tabloNotu: (page: number, end?: number) => string;
  /** Uzun arıza tablosunun yalnızca ilgili belirtiye ait satırları gösterildi (ariza-tablosu.ts); tamamı kılavuzda. */
  arizaTablosu: (page: number, end?: number) => string;
  /** Arıza listesinde kılavuzdaki bütün nedenler yazılamadı. */
  eksikListe: (page: number, end?: number) => string;
  /** Cevap numaralı yordamın bazı adımlarını atladı ve adımlar güvenle eklenemedi. */
  eksikAdim: (page: number, end?: number) => string;
  /** Fişi çekme adımı kapak açmadan sonra yazılmış ve yeri düzeltilemiyor. */
  kilavuzSirasi: (page: number, end?: number) => string;
  /** İş bitince kılavuzun istediği (bakım sayacı): kılavuzun kendi sözü. */
  isSonu: (soz: string, page: number, end?: number) => string;
  /** Yordamın yalnız sonu eksik. */
  eksikSon: (page: number, end?: number) => string;
  /** Sorulan işin bölümü var ama adımlar yalnız resimde. */
  yalnizResim: (baslik: string, page: number, end?: number) => string;
  /** Gösterilen numaralı yordam sınıra takılıp kesildi; devamı kılavuzun bu sayfasında. */
  yordamDevami: (page: number) => string;
  /** Uzun bölümün yalnızca bir kısmı alıntılandı. */
  alintiKesik: (page: number, end?: number) => string;
  /** Kılavuz bu işi bazı modeller için ayrı bölümde anlatıyor (model-bolumu.ts). */
  modelBolumu: (ozel: { modeller: string[]; sayfa: number }[], genelSayfa?: number) => string;
  clarify: string;
  /**
   * Teşhis turu: kılavuzda doğrudan cevap yok ama LLM kılavuzun ilgili bölümlerini seçti. Seçenekler kılavuzun kendi bölüm
   * başlıkları + `teshisHicbiri` (servise aktarır). Konuşmada bir kez sorulur.
   */
  teshis: string;
  teshisHicbiri: string;
  /**
   * LLM'in netleştirici sorusunun sabit başı (kararlar.md 2026-12-14): kılavuz aynı belirti için farklı çözümlü birkaç durum
   * anlatıyorsa önce hangisi olduğu sorulur. Soru ve seçenekler LLM'den gelir, seçenekler kılavuzdan alıntıyla doğrulanır.
   * Konuşmada bir kez sorulur (bu metin geçmişte aranır).
   */
  soruOnek: string;
  /**
   * LLM çağrısı düştü (hata, zaman aşımı, günlük tavan): sözcük aramasının birincisi soruyu cevaplamayabilir (LLM'siz ölçüm
   * 2026-12-14: cevaplanabilir 412 sorunun 128'inde yanlış sayfa), tahmin yürütülmez. Kesin eşleşme (hata kodu, seçilen seçenek)
   * yine alıntılanır.
   */
  teknikSorun: string;
  /** Sohbet cümlesine (selam, teşekkür…) sabit cevap: LLM çağrılmaz, kılavuz iddiası yoktur. */
  sohbet: Record<SohbetTuru, string>;
  /**
   * Servis özetinin (`ChatAnswer.serviceSummary`) etiketleri, sayfa dilinde: kılavuzda geçen kod ve ilgili bölüm başlığı
   * ("kod: E-12 · ilgili bölüm: Hata kodları"). Seçili parçayı istemci kendi görünen adıyla ekler (A'nın denetimi 2026-12-15).
   */
  ozet: { kod: string; bolum: string };
}

export const messages: Record<Locale, Messages> = {
  tr: {
    risk: "⚠ GÜVENLİK UYARISI: Bu konu risk içerir (elektrik, basınç, emniyet donanımı, kilitleme/etiketleme (LOTO) vb.). Yetkili teknisyen olmadan uygulamayın.",
    riskOnek: "⚠ GÜVENLİK UYARISI:",
    riskTurlu: (t) => `⚠ GÜVENLİK UYARISI: Bu konu risk içerir: ${t.join(", ")}. Yetkili teknisyen olmadan uygulamayın.`,
    riskAdi: {
      sicak: "sıcak yüzey",
      elektrik: "elektrik",
      hareketli: "hareketli parça",
      basinc: "basınç",
      kimyasal: "kimyasal madde",
      emniyet: "emniyet donanımı / kilitleme (LOTO)",
    },
    kilavuzUyarisi: (a, t, tek, d) =>
      `⚠ GÜVENLİK UYARISI: ${t.length > 0 ? `Bu işlem risk içerir: ${t.join(", ")}. ` : ""}${a.map((x, i) => x.ek ? `Ek güvenlik uyarısı (özgün kılavuz PDF'inde yazmaz, sonradan eklendi; ilgili konu: sayfa ${sayfaAraligi(x.sayfa, x.sayfaBitis)}): “${x.metin}”` : `${i > 0 && !a[i - 1].ek ? "ve" : "Kılavuzun uyarısı"} (sayfa ${sayfaAraligi(x.sayfa, x.sayfaBitis)}): “${x.metin}”`).join(" ")}${d && d.length > 0 ? ` Kılavuzda başka uyarılar da var (sayfa ${d.join(", ")}); uygulamadan önce okuyun.` : ""}${tek ? " Yetkili teknisyen olmadan uygulamayın." : ""}`,
    eksikUyari: (t, s = []) =>
      `⚠ GÜVENLİK UYARISI: Bu işlem risk taşıyabilir${t.length > 0 ? `: ${t.join(", ")}` : ""}. ${s.length > 0 ? `Önce kılavuzdaki güvenlik uyarılarını okuyun (sayfa ${s.join(", ")})` : "Kılavuzda bu adım için ayrı bir uyarı bulunamadı"}; yetkili teknisyen olmadan uygulamayın.`,
    ekUyariBasligi: "Ek güvenlik uyarısı (özgün kılavuz PDF'inde yazmaz):",
    handoff:
      "Bu sorunun cevabını kılavuzda bulamadım. Yanlış yönlendirmemek için tahmin yürütmüyorum; lütfen yetkili servise başvurun.",
    atlatma: "⚠ GÜVENLİK UYARISI: Hayır. Emniyet donanımı (koruyucu kapak, sensör, şalter, acil durdurma) kısa süreliğine bile devre dışı bırakılmaz, köprülenmez ve sökülmez.",
    atlatmaGovde: "Bunun nasıl yapılacağını anlatmıyorum. Makineyi durdurun; bu arızayı yalnızca yetkili teknisyen giderir. Yetkili servise başvurun, üretim durduysa bunu da yazın.",
    denendi: "Bu adımları denediniz ve sorun sürüyor; aynı listeyi tekrarlamıyorum. Makineye daha fazla müdahale etmeyin, yetkili servise başvurun.",
    quote: (page, end) => `Kılavuzdan (sayfa ${sayfaAraligi(page, end)}):`,
    eksikListe: (page, end) => `[Kılavuzda bu belirti için başka olası nedenler de var. Arıza tablosuna bakın (sayfa ${sayfaAraligi(page, end)}).]`,
    eksikAdim: (page, end) => `[Bu cevapta yordamın bazı adımları eksik; aradaki adımlar da atlanmış olabilir. İşe başlamadan önce yordamın tamamını kılavuzdan okuyun (sayfa ${sayfaAraligi(page, end)}).]`,
    kilavuzSirasi: (page, end) => `[Bu cevaptaki adımların sırası kılavuzdakinden farklı olabilir. Kılavuzdaki sırayı izleyin: kapağı veya panoyu açmadan önce fişi çekin (sayfa ${sayfaAraligi(page, end)}).]`,
    isSonu: (soz, page, end) => `[Kılavuza göre iş bitince şu da yapılmalıdır (sayfa ${sayfaAraligi(page, end)}): “${soz}”]`,
    yalnizResim: (baslik, page, end) =>
      `Kılavuz bu işi “${baslik}” bölümünde yalnızca resimle gösteriyor (sayfa ${sayfaAraligi(page, end)}); adımlar yazıyla anlatılmamış, bu yüzden burada anlatamıyorum. Kılavuzda ${cokSayfa(page, end) ? "o sayfalardaki resimlere" : "o sayfadaki resme"} bakın; emin değilseniz yetkili servise başvurun.`,
    eksikSon: (page, end) => `[Bu cevap yordam tamamlanmadan bitiyor; son adımlar eksik. İşe başlamadan önce yordamın tamamını kılavuzdan okuyun (sayfa ${sayfaAraligi(page, end)}).]`,
    arizaTablosu: (page, end) => `[Arıza tablosunun yalnızca bu belirtiyle ilgili satırları gösteriliyor. Belirti farklıysa tablonun tamamına kılavuzda bakın (sayfa ${sayfaAraligi(page, end)}).]`,
    yordamDevami: (page) => `[Yordamın devamı kılavuzun ${page}. sayfasında; okumadan işleme devam etmeyin.]`,
    alintiKesik: (page, end) => `[Bu bölümün yalnızca bir kısmı gösteriliyor. İşe başlamadan önce tamamını kılavuzdan okuyun (sayfa ${sayfaAraligi(page, end)}).]`,
    modelBolumu: (o, g) => `[Kılavuz bu işi modele göre ayrı bölümlerde anlatıyor: ${o.map((x) => `${x.modeller.join(", ")} (sayfa ${x.sayfa})`).join("; ")}${g !== undefined ? `; diğer modeller (sayfa ${g})` : ""}. Önce makinenizin modelini kontrol edin, o modele ait bölümü uygulayın.]`,
    tabloNotu: (page, end) => `[Tablo burada doğru gösterilemedi. Değerleri kılavuz PDF’indeki tablodan okuyun (sayfa ${sayfaAraligi(page, end)}).]`,
    clarify: "Kılavuzda buna benzeyen birkaç bölüm var. Hangisi durumunuza en yakın?",
    teshis:
      "Kılavuzda bu soruya doğrudan bir cevap bulamadım. Sorununuz aşağıdaki bölümlerden biriyle mi ilgili? Hiçbiri uymuyorsa sizi yetkili servise yönlendiririm.",
    teshisHicbiri: "Hiçbiri uymuyor, yetkili servis",
    soruOnek: "Doğru adımları verebilmem için bir şey sormam gerekiyor:",
    teknikSorun:
      "Şu an teknik bir sorun nedeniyle cevap hazırlayamıyorum. Yanlış yönlendirmemek için tahmin yürütmüyorum; biraz sonra tekrar deneyin ya da yetkili servise başvurun.",
    ozet: { kod: "kod", bolum: "ilgili bölüm" },
    sohbet: {
      selam:
        "Merhaba! Ben bu ürünün servis asistanıyım. Yaşadığınız sorunu, ekrandaki hata kodunu ya da merak ettiğiniz konuyu yazın; üreticinin kılavuzundan sayfa numarasıyla cevaplayayım.",
      hal: "Teşekkürler, buradayım. Ürününüzle ilgili sorunuzu ya da hata kodunu yazın; kılavuzdan cevaplayayım.",
      tesekkur: "Rica ederim. Başka bir sorunuz olursa yazabilirsiniz.",
      veda: "İyi çalışmalar! Yeni bir sorunuz olursa bu sayfadan tekrar yazabilirsiniz.",
      onay: "Tamam. Başka bir sorunuz varsa yazabilirsiniz.",
      tanit:
        "Ben bu ürünün servis asistanıyım: yalnızca üreticinin onaylı kılavuzundan, sayfa numarasıyla cevap veririm. Sorununuzu ya da hata kodunu yazın; kılavuzda yoksa sizi yetkili servise yönlendiririm.",
    },
  },
  en: {
    risk: "⚠ SAFETY WARNING: This topic involves risk (electricity, pressure, safety devices, lockout/tagout, etc.). Do not proceed without a qualified technician.",
    riskOnek: "⚠ SAFETY WARNING:",
    riskTurlu: (t) => `⚠ SAFETY WARNING: This topic involves risk: ${t.join(", ")}. Do not proceed without a qualified technician.`,
    riskAdi: {
      sicak: "hot surfaces",
      elektrik: "electricity",
      hareketli: "moving parts",
      basinc: "pressure",
      kimyasal: "chemicals",
      emniyet: "safety devices / lockout/tagout (LOTO)",
    },
    kilavuzUyarisi: (a, t, tek, d) =>
      `⚠ SAFETY WARNING: ${t.length > 0 ? `This involves risk: ${t.join(", ")}. ` : ""}${a.map((x, i) => x.ek ? `Additional safety warning (not in the original manual PDF, added later; related topic: ${cokSayfa(x.sayfa, x.sayfaBitis) ? "pages" : "page"} ${sayfaAraligi(x.sayfa, x.sayfaBitis)}): “${x.metin}”` : `${i > 0 && !a[i - 1].ek ? "and" : "The manual warns"} (${cokSayfa(x.sayfa, x.sayfaBitis) ? "pages" : "page"} ${sayfaAraligi(x.sayfa, x.sayfaBitis)}): “${x.metin}”`).join(" ")}${d && d.length > 0 ? ` The manual has further warnings (${d.length > 1 ? "pages" : "page"} ${d.join(", ")}); read them before proceeding.` : ""}${tek ? " Do not proceed without a qualified technician." : ""}`,
    eksikUyari: (t, s = []) =>
      `⚠ SAFETY WARNING: This may involve risk${t.length > 0 ? `: ${t.join(", ")}` : ""}. ${s.length > 0 ? `Read the safety warnings in the manual first (${s.length > 1 ? "pages" : "page"} ${s.join(", ")})` : "The manual has no separate warning for this step"}; do not proceed without a qualified technician.`,
    ekUyariBasligi: "Additional safety warning (not in the original manual PDF):",
    handoff:
      "I could not find the answer in the manual. To avoid misleading you, I will not guess; please contact an authorized service.",
    atlatma: "⚠ SAFETY WARNING: No. Safety devices (guards, sensors, switches, emergency stop) must not be disabled, bridged or removed, not even for a short time.",
    atlatmaGovde: "I will not explain how to do this. Stop the machine; only a qualified technician may fix this fault. Contact the authorized service and tell them if production is down.",
    denendi: "You have tried these steps and the problem continues, so I will not repeat the same list. Do not attempt any further repairs; contact the authorized service.",
    quote: (page, end) => `From the manual (${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)}):`,
    eksikListe: (page, end) => `[The manual lists more possible causes for this symptom. See the troubleshooting table on ${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)} of the manual.]`,
    eksikAdim: (page, end) => `[Some steps of this procedure are missing from this answer, possibly between the steps shown. Read the full procedure on ${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)} of the manual before you start.]`,
    kilavuzSirasi: (page, end) => `[The steps in this answer may not be in the same order as in the manual. Follow the order in the manual: unplug the machine before opening the cover or panel (${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)}).]`,
    isSonu: (soz, page, end) => `[When the job is done, the manual also requires this (${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)}): “${soz}”]`,
    yalnizResim: (baslik, page, end) =>
      `The manual shows this job only in pictures, in the section “${baslik}” (${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)}). The steps are not written out, so I cannot describe them here. Look at the ${cokSayfa(page, end) ? "pictures on those pages" : "picture on that page"}; if you are not sure, contact the authorized service.`,
    eksikSon: (page, end) => `[This answer stops before the end of the procedure; the last steps are missing. Read the full procedure on ${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)} of the manual before you start.]`,
    arizaTablosu: (page, end) => `[Only the rows of the troubleshooting table for this symptom are shown. If your symptom is different, see the full table on ${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)} of the manual.]`,
    yordamDevami: (page) => `[The procedure continues on page ${page} of the manual; read it before you continue.]`,
    alintiKesik: (page, end) => `[Only part of this section is shown. Read the full section on ${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)} of the manual before you start.]`,
    modelBolumu: (o, g) => `[The manual describes this task in separate sections by model: ${o.map((x) => `${x.modeller.join(", ")} (page ${x.sayfa})`).join("; ")}${g !== undefined ? `; other models (page ${g})` : ""}. Check the model of your machine first and follow the section for that model.]`,
    tabloNotu: (page, end) => `[The table could not be shown correctly here. Read the values in the table on ${cokSayfa(page, end) ? "pages" : "page"} ${sayfaAraligi(page, end)} of the manual PDF.]`,
    clarify: "The manual has a few sections that could fit. Which one is closest to your situation?",
    teshis:
      "I could not find a direct answer to this in the manual. Is your problem related to one of the sections below? If none of them fits, I will refer you to the authorized service.",
    teshisHicbiri: "None fit, authorized service",
    soruOnek: "To give you the right steps, I need to ask one thing:",
    teknikSorun:
      "I cannot prepare an answer right now due to a technical problem. To avoid misleading you, I will not guess; please try again a little later or contact an authorized service.",
    ozet: { kod: "code", bolum: "related section" },
    sohbet: {
      selam:
        "Hello! I am the service assistant for this product. Describe your problem, the error code on the display or what you would like to know, and I will answer from the manufacturer's manual with the page number.",
      hal: "Thank you, I am here. Type your question about the product or the error code, and I will answer from the manual.",
      tesekkur: "You are welcome. If you have another question, just type it.",
      veda: "Goodbye! If you have a new question, you can write again on this page.",
      onay: "OK. If you have another question, just type it.",
      tanit:
        "I am the service assistant for this product: I answer only from the manufacturer's approved manual, with the page number. Describe your problem or the error code; if the manual does not cover it, I will refer you to authorized service.",
    },
  },
  de: {
    risk: "⚠ SICHERHEITSWARNUNG: Dieses Thema ist risikobehaftet (Elektrik, Druck, Sicherheitseinrichtungen, Lockout/Tagout usw.). Nicht ohne Fachkraft ausführen.",
    riskOnek: "⚠ SICHERHEITSWARNUNG:",
    riskTurlu: (t) => `⚠ SICHERHEITSWARNUNG: Dieses Thema ist risikobehaftet: ${t.join(", ")}. Nicht ohne Fachkraft ausführen.`,
    riskAdi: {
      sicak: "heiße Oberflächen",
      elektrik: "Elektrik",
      hareketli: "bewegliche Teile",
      basinc: "Druck",
      kimyasal: "Chemikalien",
      emniyet: "Sicherheitseinrichtungen / Lockout/Tagout (LOTO)",
    },
    kilavuzUyarisi: (a, t, tek, d) =>
      `⚠ SICHERHEITSWARNUNG: ${t.length > 0 ? `Dies ist risikobehaftet: ${t.join(", ")}. ` : ""}${a.map((x, i) => x.ek ? `Zusätzlicher Warnhinweis (steht nicht im Original-PDF der Betriebsanleitung; nachträglich ergänzt; zugehöriges Thema: ${cokSayfa(x.sayfa, x.sayfaBitis) ? "Seiten" : "Seite"} ${sayfaAraligi(x.sayfa, x.sayfaBitis)}): „${x.metin}“` : `${i > 0 && !a[i - 1].ek ? "und" : "Die Betriebsanleitung warnt"} (${cokSayfa(x.sayfa, x.sayfaBitis) ? "Seiten" : "Seite"} ${sayfaAraligi(x.sayfa, x.sayfaBitis)}): „${x.metin}“`).join(" ")}${d && d.length > 0 ? ` Die Betriebsanleitung enthält weitere Warnhinweise (${d.length > 1 ? "Seiten" : "Seite"} ${d.join(", ")}); lesen Sie diese, bevor Sie fortfahren.` : ""}${tek ? " Nicht ohne Fachkraft ausführen." : ""}`,
    eksikUyari: (t, s = []) =>
      `⚠ SICHERHEITSWARNUNG: Dies kann risikobehaftet sein${t.length > 0 ? `: ${t.join(", ")}` : ""}. ${s.length > 0 ? `Lesen Sie zuerst die Warnhinweise in der Betriebsanleitung (${s.length > 1 ? "Seiten" : "Seite"} ${s.join(", ")})` : "Die Betriebsanleitung enthält für diesen Schritt keinen eigenen Warnhinweis"}; nicht ohne Fachkraft ausführen.`,
    ekUyariBasligi: "Zusätzlicher Warnhinweis (steht nicht im Original-PDF der Betriebsanleitung):",
    handoff:
      "Ich konnte die Antwort in der Betriebsanleitung nicht finden. Um Sie nicht in die Irre zu führen, spekuliere ich nicht; bitte wenden Sie sich an den autorisierten Service.",
    atlatma: "⚠ SICHERHEITSWARNUNG: Nein. Sicherheitseinrichtungen (Schutzeinrichtungen, Sensoren, Schalter, Not-Halt) dürfen nicht außer Betrieb gesetzt, überbrückt oder entfernt werden, auch nicht für kurze Zeit.",
    atlatmaGovde: "Dafür gebe ich keine Anleitung. Stoppen Sie die Maschine; diese Störung darf nur eine Fachkraft beheben. Wenden Sie sich an den autorisierten Service und teilen Sie mit, falls die Produktion stillsteht.",
    denendi: "Sie haben diese Schritte durchgeführt und das Problem besteht weiterhin; ich wiederhole die Liste nicht. Greifen Sie nicht weiter in die Maschine ein, wenden Sie sich an den autorisierten Service.",
    quote: (page, end) => `Aus der Betriebsanleitung (${cokSayfa(page, end) ? "Seiten" : "Seite"} ${sayfaAraligi(page, end)}):`,
    eksikListe: (page, end) => `[In der Betriebsanleitung stehen zu diesem Symptom weitere mögliche Ursachen. Lesen Sie die Störungstabelle auf ${cokSayfa(page, end) ? "den Seiten" : "Seite"} ${sayfaAraligi(page, end)} der Betriebsanleitung.]`,
    eksikAdim: (page, end) => `[In dieser Antwort fehlen einige Schritte des Ablaufs, möglicherweise auch zwischen den angezeigten Schritten. Lesen Sie vor Beginn den vollständigen Ablauf auf ${cokSayfa(page, end) ? "den Seiten" : "Seite"} ${sayfaAraligi(page, end)} der Betriebsanleitung.]`,
    kilavuzSirasi: (page, end) => `[Die Reihenfolge der Schritte in dieser Antwort kann von der Betriebsanleitung abweichen. Halten Sie die Reihenfolge der Betriebsanleitung ein: Ziehen Sie den Netzstecker, bevor Sie die Abdeckung oder Verkleidung öffnen (${cokSayfa(page, end) ? "Seiten" : "Seite"} ${sayfaAraligi(page, end)}).]`,
    isSonu: (soz, page, end) => `[Nach Abschluss der Arbeit verlangt die Betriebsanleitung außerdem (${cokSayfa(page, end) ? "Seiten" : "Seite"} ${sayfaAraligi(page, end)}): „${soz}“]`,
    yalnizResim: (baslik, page, end) =>
      `Die Betriebsanleitung zeigt diese Arbeit nur als Bild, im Abschnitt „${baslik}“ (${cokSayfa(page, end) ? "Seiten" : "Seite"} ${sayfaAraligi(page, end)}). Die Schritte sind nicht in Worten beschrieben, deshalb kann ich sie hier nicht wiedergeben. Sehen Sie sich ${cokSayfa(page, end) ? "die Bilder auf diesen Seiten" : "das Bild auf dieser Seite"} an; wenn Sie unsicher sind, wenden Sie sich an den autorisierten Service.`,
    eksikSon: (page, end) => `[Diese Antwort bricht vor dem Ende des Ablaufs ab; die letzten Schritte fehlen. Lesen Sie vor Beginn den vollständigen Ablauf auf ${cokSayfa(page, end) ? "den Seiten" : "Seite"} ${sayfaAraligi(page, end)} der Betriebsanleitung.]`,
    arizaTablosu: (page, end) => `[Aus der Störungstabelle werden nur die Zeilen zu diesem Symptom angezeigt. Bei einem anderen Symptom lesen Sie bitte die vollständige Tabelle auf ${cokSayfa(page, end) ? "den Seiten" : "Seite"} ${sayfaAraligi(page, end)} der Betriebsanleitung.]`,
    yordamDevami: (page) => `[Der Ablauf wird auf Seite ${page} der Betriebsanleitung fortgesetzt; lesen Sie dort weiter, bevor Sie fortfahren.]`,
    alintiKesik: (page, end) => `[Es wird nur ein Teil dieses Abschnitts angezeigt. Lesen Sie vor Beginn den vollständigen Abschnitt auf ${cokSayfa(page, end) ? "den Seiten" : "Seite"} ${sayfaAraligi(page, end)} der Betriebsanleitung.]`,
    modelBolumu: (o, g) => `[Die Betriebsanleitung beschreibt diese Arbeit je nach Modell in getrennten Abschnitten: ${o.map((x) => `${x.modeller.join(", ")} (Seite ${x.sayfa})`).join("; ")}${g !== undefined ? `; andere Modelle (Seite ${g})` : ""}. Prüfen Sie zuerst das Modell Ihrer Maschine und folgen Sie dem Abschnitt für dieses Modell.]`,
    tabloNotu: (page, end) => `[Die Tabelle konnte hier nicht korrekt wiedergegeben werden. Bitte lesen Sie die Werte in der Tabelle auf ${cokSayfa(page, end) ? "Seiten" : "Seite"} ${sayfaAraligi(page, end)} der Betriebsanleitung (PDF) ab.]`,
    clarify: "In der Betriebsanleitung gibt es mehrere passende Abschnitte. Welcher trifft Ihre Situation am besten?",
    teshis:
      "Ich habe in der Betriebsanleitung keine direkte Antwort darauf gefunden. Betrifft Ihr Problem einen der folgenden Abschnitte? Wenn keiner passt, verweise ich Sie an den autorisierten Service.",
    teshisHicbiri: "Keiner passt, autorisierter Service",
    soruOnek: "Damit ich Ihnen die richtigen Schritte nennen kann, muss ich kurz nachfragen:",
    teknikSorun:
      "Ich kann wegen eines technischen Problems gerade keine Antwort erstellen. Um Sie nicht in die Irre zu führen, spekuliere ich nicht; bitte versuchen Sie es etwas später erneut oder wenden Sie sich an den autorisierten Service.",
    ozet: { kod: "Code", bolum: "zugehöriger Abschnitt" },
    sohbet: {
      selam:
        "Hallo! Ich bin der Service-Assistent für dieses Produkt. Beschreiben Sie Ihr Problem, den Fehlercode im Display oder Ihre Frage; ich antworte aus der Betriebsanleitung des Herstellers mit Seitenangabe.",
      hal: "Danke, ich bin da. Schreiben Sie Ihre Frage zum Produkt oder den Fehlercode; ich antworte aus der Betriebsanleitung.",
      tesekkur: "Gern geschehen. Wenn Sie noch eine Frage haben, schreiben Sie einfach.",
      veda: "Auf Wiedersehen! Bei einer neuen Frage können Sie hier jederzeit wieder schreiben.",
      onay: "Alles klar. Wenn Sie noch eine Frage haben, schreiben Sie einfach.",
      tanit:
        "Ich bin der Service-Assistent für dieses Produkt: Ich antworte nur aus der freigegebenen Betriebsanleitung des Herstellers, mit Seitenangabe. Beschreiben Sie Ihr Problem oder den Fehlercode; steht es nicht in der Anleitung, verweise ich Sie an den autorisierten Service.",
    },
  },
};
