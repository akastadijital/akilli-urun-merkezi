import { strToU8, zipSync } from "fflate";
import { expect, it } from "vitest";
import { wordDenetle } from "./word";

const belge = (rels = "", tur = "wordprocessingml.document.main+xml") =>
  zipSync({ "[Content_Types].xml": strToU8(`<Types>${tur}</Types>`), "word/_rels/document.xml.rels": strToU8(`<Relationships>${rels}</Relationships>`), "word/document.xml": strToU8("<w/>") });
const bag = (tur: string, kip = ' TargetMode="External"') => `<Relationship Id="r" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${tur}" Target="https://x.example/a"${kip}/>`;

it("düz belge, köprü ve gömülü resim geçer", () => {
  expect(wordDenetle("Kılavuz.DOCX", belge(bag("hyperlink") + bag("image", "")))).toBeNull();
});
it("bağlı resim ve uzak şablon geçmez", () => {
  for (const t of ["image", "attachedTemplate", "oleObject"]) expect(wordDenetle("a.docx", belge(bag("hyperlink") + bag(t))), t).toMatch(/bağlı/);
});
it("eski biçim, makrolu, bozuk ve Word olmayan dosya nedeniyle reddedilir", () => {
  expect(wordDenetle("a.doc", belge())).toMatch(/\.docx/);
  expect(wordDenetle("a.docx", belge("", "application/vnd.ms-word.document.macroEnabled.main+xml"))).toMatch(/makro/);
  expect(wordDenetle("a.docx", new Uint8Array([1, 2, 3]))).toMatch(/parolalı/);
  expect(wordDenetle("a.docx", zipSync({ "x.txt": strToU8("x") }))).toMatch(/geçerli/);
});
