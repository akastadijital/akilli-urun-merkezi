// Sahip: A. Masaüstü uygulamasının panele açtığı köprü (masaustu/src/panel/preload.ts). Tarayıcıda yoktur.
export type WordCevabi = { tamam: true; pdf: Uint8Array<ArrayBuffer>; sayfa: number } | { tamam: false; neden: string };
type Masaustu = { pdf?: (yol: string) => Promise<Uint8Array<ArrayBuffer>>; word?: (docx: Uint8Array) => Promise<WordCevabi> };
export const masaustu = (): Masaustu | undefined => (window as unknown as { masaustu?: Masaustu }).masaustu;
