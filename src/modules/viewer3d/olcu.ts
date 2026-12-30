// Makinenin dış ölçüleri: ölçü çizgilerinin uçları ve kullanıcının dilinde metni (saf).
import type { SayfaDili } from "../../lib/types";

type Vec = { x: number; y: number; z: number };
export interface Olculer {
  /** Metre. glTF kuralı: +y yukarı, +z ön; en = x, derinlik = z. */
  boyut: Vec;
  merkez: Vec;
}

/** Kamera hazır açıları (camera-orbit). "on" makinenin +z yüzüdür. */
export const ACILAR = { izo: "35deg 70deg auto", on: "0deg 90deg auto", yan: "90deg 90deg auto", ust: "0deg 0deg auto" } as const;
export type Aci = keyof typeof ACILAR;

/** Ölçü köşeleri: ön alt kenar a-b (en), sağ alt kenar b-c (derinlik), sağ arka dikey c-d (yükseklik); modelden biraz açıkta. */
export function olcuKoseleri({ boyut, merkez }: Olculer): { a: Vec; b: Vec; c: Vec; d: Vec } {
  const pay = Math.max(boyut.x, boyut.y, boyut.z) * 0.04;
  const [x0, x1] = [merkez.x - boyut.x / 2, merkez.x + boyut.x / 2 + pay];
  const [y0, y1] = [merkez.y - boyut.y / 2, merkez.y + boyut.y / 2];
  const [z0, z1] = [merkez.z - boyut.z / 2, merkez.z + boyut.z / 2 + pay];
  return { a: { x: x0, y: y0, z: z1 }, b: { x: x1, y: y0, z: z1 }, c: { x: x1, y: y0, z: z0 }, d: { x: x1, y: y1, z: z0 } };
}

/** Üç ölçü aynı birimle: en uzun kenar 1 m ve üstüyse metre (1,81 m), değilse santimetre (42,5 cm). Rakamlar Latin. */
export function olcuMetni({ boyut }: Olculer, dil: SayfaDili): { en: string; derinlik: string; yukseklik: string } {
  const metre = Math.max(boyut.x, boyut.y, boyut.z) >= 1;
  const f = new Intl.NumberFormat(dil === "ar" ? "ar-u-nu-latn" : dil, { minimumFractionDigits: metre ? 2 : 1, maximumFractionDigits: metre ? 2 : 1 });
  const yaz = (v: number) => (metre ? `${f.format(v)} m` : `${f.format(v * 100)} cm`);
  return { en: yaz(boyut.x), derinlik: yaz(boyut.z), yukseklik: yaz(boyut.y) };
}
