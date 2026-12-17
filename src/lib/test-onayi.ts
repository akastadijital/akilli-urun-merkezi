// Sahip: A. TEST onayı (üretici onayı değildir) tanıma: yedek içe aktarma ve uyum denetimi aynı kuralı kullanır.
// Onaylayan adında ya da onay notunda "test" sözcüğü geçiyorsa (büyük/küçük harf fark etmez) TEST onayı sayılır.
// Bilerek geniş: yanlış pozitifin bedeli taslak kalmak ya da "gözden geçir", yanlış negatifin bedeli onaysız yayın.

const TEST = /\btest\b/i;

export function testOnayiMi(onaylayan: string | null | undefined, not?: string | null): boolean {
  return TEST.test(onaylayan ?? "") || TEST.test(not ?? "");
}
