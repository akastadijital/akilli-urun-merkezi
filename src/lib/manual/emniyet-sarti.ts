// Sahip: A. Paket denetimi: hata kodunun çözümü, aynı bölümün emniyet şartını taşıyor mu; "durduğundan emin olun" diyen bölüm riskli mi.
// Çözüm adımları bölümden ayrı gösterilir (arıza kodları listesi): oradan düşen şartı kullanıcı görmez.
// Yalnızca uyarır; şart bölümün başka bir işine ait olabilir, karar kılavuzu okuyanındır. Şartın varlığına bakar: adımların sırası ve
// başka sayfadaki şart görülmez, uyarı çıkmaması "eksiksiz" demek değildir.

import { trHarf } from "@/lib/ai/text";

/** [şart, bölümde de çözümde de aranan ifade (tr/en/de)] */
const SARTLAR: [string, RegExp][] = [
  ["makinenin tamamen durması", trHarf(/durdu[ğg]undan emin|tamamen dur(?!ula)|dur(ana|masını|duktan)|complete(ly)? stop|has (completely |fully )?stopped|(until|wait)[^.]{0,40}\bstop(s|ped)?\b|vollst[äa]ndig still|stillst(and|eht|ehen)|bis [^.]{0,40}\bsteht\b/iu)],
  ["enerjinin kilitlenmesi", trHarf(/\bLOTO\b|enerji\p{L}* [^.;]{0,20}(kes|kilitle)|lock(ed|ing)?[ -]?out|energie\p{L}* [^.;]{0,30}sperr|wiedereinschalten [^.;]{0,20}sichern|freischalten/iu)],
  ["fişin ya da elektriğin kesilmesi", trHarf(/fi[şs]\p{L}* [^.;]{0,30}[çc][ıie]k|elektri[ğk]\p{L}* [^.;]{0,15}kes|unplug|(disconnect|remove|pull|take)\p{L}* [^.;]{0,30}\b(power (plug|cord|source|supply)|mains)|(remove|pull)\p{L}* the plug (from|out)|(netz)?stecker [^.;]{0,30}zieh|zieh\p{L}* [^.;]{0,20}stecker/iu)],
  ["gücün kapatılması", trHarf(/g[üu]c\p{L}* kapat|makine\p{L}* kapat|(turn|switch|shut)(ed|ing)? (off )?(the )?(power|machine|unit|main switch)|power [^.;]{0,12}\boff\b|ausschalt|ausgeschaltet|schalten sie [^.;]{0,30}\baus\b/iu)],
  ["basıncın boşaltılması", trHarf(/(bas[ıi]n[cç]|hava)\p{L}* ([^.;]{0,15} )?(bo[şs]alt|tahliye)|(release|relieve|bleed|drain)\p{L}* [^.;]{0,30}\b(pressure|air (tank|line|receiver))|depressuri[sz]|druck\p{L}* [^.;]{0,20}(\bab\b|ablassen|abgelassen|abbauen)|drucklos/iu)],
  ["herkesin uzaklaşması", trHarf(/uzakla[şs](?!t[ıi]r)|(everyone|everybody|all persons?|bystanders?) [^.;]{0,30}(away|clear)|stand clear|alle entfernt|personen [^.;]{0,30}entfern/iu)],
  ["sıcak yüzeye dokunulmaması", trHarf(/(s[ıi]cak|so[ğg]u(yana|madan))\p{L}* [^.;]{0,40}dokunma|dokunma\p{L}* [^.;]{0,30}s[ıi]cak|(not|never|avoid) touch\p{L}* [^.;]{0,30}hot|cool[^.;]{0,20}before touching|heiß\p{L}* [^.;]{0,30}ber[üu]hr|ber[üu]hr\p{L}* [^.;]{0,20}heiß/iu)],
  ["yetkili teknisyen ya da servis", trHarf(/yetkili|(qualified|authori[sz]ed|trained) (technician|service|personnel|electrician)|fachkraft|autorisierte\p{L}* service|elektrofach/iu)],
  ["koruyucu donanım", trHarf(/(eldiven|g[öo]zl[üu][ğk]|maske)\p{L}* (kullan|tak|giy)|wear [^.;]{0,30}(gloves|goggles|glasses|protection)|(schutzbrille|handschuhe)\p{L}* [^.;]{0,15}trag/iu)],
  ["emniyet donanımının devre dışı bırakılmaması", trHarf(/devre d[ıi][şs][ıi] b[ıi]rakma|(not|never) (disable|bypass|defeat)|nicht [^.;]{0,20}(deaktivier|überbrück|außer kraft)|deaktivieren sie [^.;]{0,40}nicht/iu)],
];
/** Yalnız "önce tamamen durduğundan emin olun" biçimi: "makine durur" gibi anlatım uyarı değildir. */
const DURMA_SARTI = trHarf(/durdu[ğg]undan emin|tamamen dur(ana|duktan|mas[ıi]n)|dur(ana|masını) [^.]{0,15}bekle|(make sure|ensure|wait|until)[^.]{0,80}(complete(ly)? stop|(completely |fully )?stopped\b|\bto stop\b|\bstops\b)|(sicher|warten|bis|bevor)[^.]{0,80}stillst(and|eht|ehen)|warten [^.]{0,30}bis [^.]{0,40}\bsteht\b|stillst(and|eht)[^.]{0,20}(abwarten|sicher)/iu);

interface Bolum { baslik: string; sayfaBaslangic: number; sayfaBitis: number; metin: string; risk: boolean }
interface Kod { kod: string; sayfa: number; cozumAdimlari?: string | null }

export function emniyetSartiUyarilari(parcalar: Bolum[], hataKodlari: Kod[]): string[] {
  const u: string[] = [];
  parcalar.forEach((p, i) => {
    if (!p.risk && DURMA_SARTI.test(p.metin))
      u.push(`parcalar[${i}] ("${p.baslik}", sayfa ${p.sayfaBaslangic}): makinenin durmasını şart koşuyor ama risk:false. Bölümü okuyun; hareketli parçayla ilgiliyse risk:true yapın.`);
  });
  hataKodlari.forEach((h, i) => {
    const cozum = h.cozumAdimlari?.trim();
    if (!cozum) return; // çözüm yoksa kullanıcı bölümü açar, düşen şart da yok
    const bolum = parcalar.filter((p) => p.sayfaBaslangic <= h.sayfa && h.sayfa <= p.sayfaBitis).map((p) => p.metin).join("\n");
    const eksik = SARTLAR.filter(([, k]) => k.test(bolum) && !k.test(cozum)).map(([ad]) => ad);
    if (eksik.length > 0) u.push(`hataKodlari[${i}] ("${h.kod}", sayfa ${h.sayfa}): aynı sayfadaki bölümün emniyet şartı çözüm adımlarında yok: ${eksik.join(", ")}.`);
  });
  return u;
}
