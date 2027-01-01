// Gizlilik metni yalnızca sistemin gerçekten yaptığını yazar (src/lib/gizlilik.ts). Bu test, metnin kodla ayrıştığı bilinen
// noktaları yedi dilde sabitler: değişen davranış aynı PR'da bütün dillere yazılmalı.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gizlilik } from "./gizlilik";
import { dagitikAnahtar } from "./hiz-siniri";
import { sayfaDilleri } from "./i18n";
import type { SayfaDili } from "./types";

const tumMetin = (l: SayfaDili) => [gizlilik[l].giris, ...gizlilik[l].bolumler.flatMap((b) => [b.baslik, ...b.maddeler])].join("\n");

/** Metinde bulunması gereken ifadeler; her dil zorunlu (TypeScript eksik dili reddeder). */
const KANIT: Record<string, Record<SayfaDili, RegExp>> = {
  "IP ve oturum özeti veritabanında": {
    tr: /geri çevrilemez özetleri .*veritabanında/,
    en: /irreversible hashes .* kept in the database/,
    de: /in der Datenbank .*nicht umkehrbare Hashwerte/,
    fr: /empreintes irréversibles .* dans la base de données/,
    it: /nel database impronte irreversibili/,
    es: /en la base de datos resúmenes criptográficos irreversibles/,
    ar: /في قاعدة البيانات .*بصمات منفصلة لا يمكن عكسها/,
  },
  "sayaçlar: soru, fotoğraf, servis özeti, talep": {
    tr: /soru, fotoğraf, servis özeti ve talep sayaçları/,
    en: /question, photo, service summary and request counters/,
    de: /Zähler der Fragen, Fotos, Service-Zusammenfassungen und Anfragen/,
    fr: /compteurs de questions, de photos, de résumés et de demandes/,
    it: /contatori di domande, foto, sintesi e richieste/,
    es: /contadores de preguntas, fotos, resúmenes para el servicio y solicitudes/,
    ar: /لعدّادات الأسئلة والصور والملخصات والطلبات/,
  },
  "asistanda kullanıcının yazdığı dil kaydedilir": {
    tr: /yazdığınız dil/,
    en: /the language you write in/,
    de: /die Sprache, in der Sie schreiben/,
    fr: /la langue dans laquelle vous écrivez/,
    it: /la lingua in cui scrive/,
    es: /el idioma en que escribe/,
    ar: /اللغة التي تكتب بها/,
  },
  "onaylayanın adı herkese açık yazar": {
    tr: /HTML kopyasında ve güvenlik föyünde yazar; bunları ürün sayfasını açan herkes/,
    en: /HTML copy of the manual and in the safety sheet; anyone/,
    de: /HTML-Fassung der Betriebsanleitung und im Sicherheitsblatt; beide kann jeder/,
    fr: /copie HTML de la notice et dans la fiche de sécurité, visibles par toute personne/,
    it: /copia HTML del manuale e nella scheda di sicurezza, visibili a chiunque/,
    es: /copia HTML del manual y en la hoja de seguridad, visibles para cualquiera/,
    ar: /نسخة HTML من الدليل وفي ورقة السلامة/,
  },
  "yapay zekâ hizmeti AB dışında olabilir": {
    tr: /Avrupa Birliği dışındaki sunucularda/,
    en: /outside the European Union/,
    de: /außerhalb der Europäischen Union/,
    fr: /hors de l’Union européenne/,
    it: /fuori dall’Unione europea/,
    es: /fuera de la Unión Europea/,
    ar: /خارج الاتحاد الأوروبي/,
  },
  "taş showroom'u: alıcının fotoğrafı saklanmaz": {
    tr: /Saklanmaz, başka hizmete iletilmez ve ihracatçıya gönderilmez/, en: /not stored, not passed to another service and not sent to the exporter/, de: /nicht gespeichert, nicht an einen anderen Dienst weitergegeben/,
    fr: /ni enregistrée, ni transmise à un autre service/, it: /Non viene conservata, né trasmessa a un altro servizio/, es: /No se guarda, no se transmite a otro servicio/, ar: /لا تُحفظ الصورة ولا تُنقل إلى خدمة أخرى/,
  },
  "taş showroom'u: alıcı yalnız bildirim gününü görür": {
    tr: /Alıcıya yalnızca bildirim günü gösterilir/, en: /Buyers only see the day it was reported/, de: /Käufern wird nur der Tag der Mitteilung angezeigt/,
    fr: /Les acheteurs ne voient que le jour de la communication/, it: /Agli acquirenti viene mostrato solo il giorno della comunicazione/,
    es: /A los compradores solo se les muestra el día de la comunicación/, ar: /لا يظهر للمشترين سوى يوم الإبلاغ/,
  },
  "sayaç özetleri: taş sayımı da sayılır": {
    tr: /talep sayaçları ile taş showroom'u sayaçları/, en: /request counters and the stone showroom counters/, de: /Anfragen sowie des Naturstein-Showrooms/, fr: /demandes ainsi que ceux du showroom de pierre/,
    it: /richieste e per quelli dello showroom di pietra/, es: /solicitudes y para los del showroom de piedra/, ar: /والطلبات ومعرض الحجر/,
  },
  "taş showroom'u: plaka ve düğme sayılır, girilen ölçü kaydedilmez": {
    tr: /Taş plakasının sayfası[^]*Yazdığınız ölçüler[^]*kaydedilmez/,
    en: /page of a stone slab[^]*The sizes you enter[^]*not stored/,
    de: /Seite einer Steinplatte[^]*Die eingegebenen Maße[^]*nicht gespeichert/,
    fr: /page d’une tranche de pierre[^]*Les dimensions que vous saisissez[^]*pas enregistrés/,
    it: /pagina di una lastra[^]*Le misure inserite[^]*non vengono salvati/,
    es: /página de una tabla de piedra[^]*Las medidas que introduce[^]*no se guardan/,
    ar: /صفحة لوح حجري[^]*لا تُحفظ المقاسات/,
  },
  "oturum numarası veritabanında da durur": {
    tr: /veritabanında da saklanır/,
    en: /also stored in the database/,
    de: /auch in der Datenbank gespeichert/,
    fr: /aussi enregistré dans la base de données/,
    it: /salvato anche nel database/,
    es: /se guarda también en la base de datos/,
    ar: /أيضًا في قاعدة البيانات/,
  },
};

describe("gizlilik metni", () => {
  it.each(sayfaDilleri)("%s: Türkçeyle aynı yapı, boş alan yok, güncelleme tarihi yazar", (l) => {
    const yapi = (d: SayfaDili) => gizlilik[d].bolumler.map((b) => b.maddeler.length);
    expect(yapi(l)).toEqual(yapi("tr"));
    const g = gizlilik[l];
    for (const m of [g.baslik, g.giris, g.isletici, g.iletisimYok, ...g.bolumler.flatMap((b) => [b.baslik, ...b.maddeler])]) expect(m.trim()).not.toBe("");
    expect(g.iletisim("a@b.co")).toContain("a@b.co");
    expect(g.guncelleme).toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  describe.each(Object.entries(KANIT))("%s", (_ad, diller) => {
    it.each(sayfaDilleri)("%s", (l) => expect(tumMetin(l)).toMatch(diller[l]));
  });

  it("kod: anahtar HMAC özetidir, IP açık yazılmaz", () => {
    expect(dagitikAnahtar("sohbet:ip", "203.0.113.5", "gizli")).not.toContain("203.0.113.5");
  });

  it("IP özeti yazan sayaçlar metinde sayılanlardır; yeni sayaç eklenirse metin de değişmeli", () => {
    const dosyalar = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== "lib/hiz-siniri.ts")
      .filter((f) => /dagitikIzin\(|yardimciSinir\(/.test(readFileSync(join("src", f), "utf8")));
    expect(dosyalar.sort()).toEqual(["app/api/chat/route.ts", "app/api/foto/route.ts", "app/api/servis-ozeti/route.ts", "app/api/tas-olcum/route.ts",
      "app/api/tas-yuzey/route.ts", "lib/ai/yardimci-sinir.ts", "modules/talep/sinir.ts"]);
  });

  it("eski yanlış ifadeler geri gelmez", () => {
    for (const l of sayfaDilleri) {
      expect(tumMetin(l)).not.toMatch(/bellekte kullanılır, kaydedilmez|used briefly in memory|im Arbeitsspeicher/);
      expect(tumMetin(l)).not.toMatch(/Cevap bir yapay zekâ hizmetiyle yazılıyorsa|If the answer is written by an AI service|Wird die Antwort von einem KI-Dienst formuliert/);
    }
  });
});
