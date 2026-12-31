// Sahip: A. Paket denetimi: hata kodunun çözümü, aynı bölümün emniyet şartını taşıyor mu; "durduğundan emin olun" diyen bölüm riskli mi.
// Çözüm adımları bölümden ayrı gösterilir (arıza kodları listesi): oradan düşen şartı kullanıcı görmez.
// Yalnızca uyarır; şart bölümün başka bir işine ait olabilir, karar kılavuzu okuyanındır.

/** [şart, bölümde de çözümde de aranan ifade (tr/en/de)] */
const SARTLAR: [string, RegExp][] = [
  ["makinenin tamamen durması", /durdu[ğg]undan emin|tamamen dur|complete(ly)? stop|has (completely |fully )?stopped|until .{0,40}\bstop(s|ped)\b|vollst[äa]ndig still|stillst(and|eht|ehen)/iu],
  ["enerjinin kilitlenmesi", /\bLOTO\b|enerji\p{L}* (kes|kilitle)|lock(ed|ing)?[ -]?out|energie \p{L}*\s?(ge)?sperr/iu],
  ["fişin çekilmesi", /fi[şs]\p{L}* \p{L}*\s?[çc]ek|unplug|(disconnect|remove|pull|take)\p{L}* .{0,30}\b(plug|power (cord|source|supply))|netzstecker|stecker .{0,20}zieh/iu],
  ["gücün kapatılması", /g[üu]c\p{L}* kapat|(turn|switch|shut)(ed|ing)? (the |off |power )*.{0,20}\boff\b|power .{0,12}\boff\b|ausschalt|ausgeschaltet/iu],
  ["basıncın boşaltılması", /bas[ıi]nc\p{L}* (bo[şs]alt|tahliye)|(release|relieve|bleed|drain)\p{L}* .{0,30}(pressure|air)|druck .{0,20}\b(ab|ablassen|abgelassen)\b/iu],
  ["herkesin uzaklaşması", /uzakla[şs]|(everyone|everybody|all persons?|bystanders?) .{0,30}(away|clear)|stand clear|alle entfernt|personen .{0,30}entfern/iu],
  ["sıcak yüzeye dokunulmaması", /(s[ıi]cak|soğu)\p{L}* .{0,40}dokunma|dokunma\p{L}* .{0,30}s[ıi]cak|(not|never|avoid) touch\p{L}* .{0,30}hot|hot .{0,30}(not|never) touch|heiß\p{L}* .{0,30}(nicht |keine )?ber[üu]hr|ber[üu]hr\p{L}* .{0,20}heiß/iu],
];
/** Yalnız "önce tamamen durduğundan emin olun" biçimi: "makine durur" gibi anlatım uyarı değildir. */
const DURMA_SARTI = /durdu[ğg]undan emin|tamamen dur(ana|duktan|mas[ıi]n)|(make sure|ensure|wait|until|before)[^.]{0,80}(complete(ly)? stop|(completely |fully )?stopp?(ed|s)\b)|(sicher|warten|bis|bevor)[^.]{0,80}stillst(and|eht|ehen)|stillst(and|eht)[^.]{0,20}(abwarten|sicher)/iu;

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
