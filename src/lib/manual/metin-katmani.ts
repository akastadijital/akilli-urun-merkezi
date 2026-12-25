// Sahip: A. Taranmış PDF'e görünmez metin katmanı ekler (aranabilir PDF). Sayfanın görüntüsü değişmez; sihirbazın geri kalanı
// (okuma, işleme, müşterinin indirdiği dosya) sıradan bir PDF görür. Metin insan denetiminden geçmiş hâliyle gelir.
import { PDFDocument, PDFDict, PDFHexString, PDFName, PDFOperator, PDFOperatorNames as Op, PDFNumber } from "pdf-lib";

/** PDF bilgi sözlüğündeki iz: metni tanımayla gelen sayfalar ("3,4,5"). İşleme bunu üreticiye sorulacak uyarıya çevirir. */
export const TANIMA_ANAHTARI = "AumMetinTanima";

/**
 * Elle eklenen satırın başındaki görünmez iz (özel kullanım karakteri). Okuyucu bu satırları konumuna bakmadan sayfanın sonuna koyar;
 * yoksa iki sütunlu sayfada bir sütunun içine, uyarı etiketiyle metninin arasına girebiliyordu.
 */
export const EK_ISARETI = "\uE0AE";

/** Konumlar PDF kullanıcı uzayında (punto); x,y taban çizgisinin başı. */
export interface KatmanSatiri {
  metin: string;
  x: number;
  y: number;
  genislik: number;
  boy: number;
}
export interface KatmanSayfasi {
  sayfa: number;
  /** Sayfanın /Rotate açısı; metin görünen yönde yazılır. */
  aci: number;
  satirlar: KatmanSatiri[];
}

// Tesseract'ın çizgisiz yazı tipi (pdf.ttf, Apache-2.0): bütün karakterler boş glif, genişlik 0,5 em.
const YAZI =
  "AAEAAAAKAIAAAwAgT1MvMlbeyJQAAAEoAAAAYGNtYXAACgA0AAABkAAAAB5nbHlmFSJBJAAAAbgAAAAYaGVhZAt48WUAAACsAAAANmhoZWEMAgQCAAAA5AAAACRobXR4BAAAAAAAAYgAAAAIbG9jYQAMAAAAAAGwAAAABm1heHAABAAFAAABCAAAACBuYW1l8usW2gAAAdAAAABLcG9zdAABAAEAAAIcAAAAIAABAAAAAQAAsJRxEF8PPPUEBwgAAAAAAM+a/G4AAAAA1MOn8gAAAAAEAAgAAAAAEAACAAAAAAAAAAEAAAgA//8AAAQAAAAAAAQAAAEAAAAAAAAAAAAAAAAAAAACAAEAAAACAAQAAQAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAwAAAZAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUAAQABAAAAAAAAAAAAAAAAAAAAAAAAAAAAR09PRwBAAAAAAAAB//8AAAABAAGAAAAAAAAAAAAAAAAAAAABAAAAAAAABAAAAAAAAAIAAQAAAAAAFAADAAAAAAAUAAYACgAAAAAAAAAAAAAAAAAMAAAAAQAAAAAEAAgAAAMAADEhESEEAPwACAAAAAADACoAAAADAAAABQAWAAAAAQAAAAAABQALABYAAwABBAkABQAWAAAAVgBlAHIAcwBpAG8AbgAgADEALgAwVmVyc2lvbiAxLjAAAAEAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAA=";
const CMAP = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
1 beginbfrange
<0000> <FFFF> <0000>
endbfrange
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;

function yaziTipi(doc: PDFDocument) {
  const c = doc.context;
  const ttf = Uint8Array.from(atob(YAZI), (h) => h.charCodeAt(0));
  const gid = new Uint8Array(131072);
  for (let i = 1; i < gid.length; i += 2) gid[i] = 1; // her karakter 1. (boş) glif
  const tanim = c.register(
    c.obj({
      Type: "FontDescriptor", FontName: "GlyphLessFont", Flags: 5, FontBBox: [0, 0, 500, 1000], Ascent: 1000, Descent: -1, CapHeight: 1000,
      ItalicAngle: 0, StemV: 80, FontFile2: c.register(c.flateStream(ttf, { Length1: ttf.length })),
    }),
  );
  const alt = c.register(
    c.obj({
      Type: "Font", Subtype: "CIDFontType2", BaseFont: "GlyphLessFont", DW: 500, FontDescriptor: tanim, CIDToGIDMap: c.register(c.flateStream(gid)),
      CIDSystemInfo: { Registry: PDFHexString.of("41646F6265"), Ordering: PDFHexString.of("4964656E74697479"), Supplement: 0 },
    }),
  );
  return c.register(
    c.obj({ Type: "Font", Subtype: "Type0", BaseFont: "GlyphLessFont", Encoding: "Identity-H", DescendantFonts: [alt], ToUnicode: c.register(c.flateStream(CMAP)) }),
  );
}

/** UTF-16BE onaltılık; temel düzlem dışındaki karakter (emoji) yazılmaz. */
function kodla(s: string): { hex: string; adet: number } {
  let hex = "";
  let adet = 0;
  for (const h of s) {
    if (h.length > 1) continue;
    hex += h.charCodeAt(0).toString(16).padStart(4, "0");
    adet++;
  }
  return { hex, adet };
}

/** Şifreli PDF'te pdf-lib hata fırlatır; çağıran kullanıcıya söyler. */
export async function metinKatmaniEkle(pdf: Uint8Array, sayfalar: KatmanSayfasi[]): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.load(pdf);
  const yazi = yaziTipi(doc);
  const n = (v: number) => PDFNumber.of(Math.round(v * 1000) / 1000);
  for (const s of sayfalar) {
    const sayfa = doc.getPage(s.sayfa - 1);
    const ad = sayfa.node.newFontDictionary("AumMetin", yazi);
    const r = (s.aci * Math.PI) / 180;
    const [cos, sin] = [Math.round(Math.cos(r)), Math.round(Math.sin(r))];
    const ops = [PDFOperator.of(Op.PushGraphicsState), PDFOperator.of(Op.BeginText), PDFOperator.of(Op.SetTextRenderingMode, [n(3)])];
    for (const l of s.satirlar) {
      const { hex, adet } = kodla(l.metin.trim());
      if (!adet) continue;
      const boy = Math.max(1, l.boy);
      ops.push(
        PDFOperator.of(Op.SetFontAndSize, [ad, n(boy)]),
        PDFOperator.of(Op.SetTextHorizontalScaling, [n(Math.max(1, (100 * l.genislik) / (adet * 0.5 * boy)))]),
        PDFOperator.of(Op.SetTextMatrix, [n(cos), n(sin), n(-sin), n(cos), n(l.x), n(l.y)]),
        PDFOperator.of(Op.ShowText, [PDFHexString.of(hex)]),
      );
    }
    ops.push(PDFOperator.of(Op.EndText), PDFOperator.of(Op.PopGraphicsState));
    sayfa.pushOperators(...ops);
  }
  const bilgi = doc.context.lookup(doc.context.trailerInfo.Info, PDFDict);
  bilgi.set(PDFName.of(TANIMA_ANAHTARI), PDFHexString.fromText(sayfalar.map((s) => s.sayfa).join(",")));
  return (await doc.save()) as Uint8Array<ArrayBuffer>;
}
