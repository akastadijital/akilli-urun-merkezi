// Sahip: A. Sohbet cümlesi ("merhaba", "teşekkürler", "bye", "tamam") tanıma: LLM'e ve aramaya gitmeden sabit cevap.
// Neden: selam veren kullanıcı "kılavuzda bulamadım, servise başvurun" alıyordu ve her selam bir LLM çağrısı harcıyordu.
// Kural dar tutulur: mesajın TAMAMI bilinen kalıplardan oluşmalı ("merhaba, E-12 veriyor" asistana gider). Şüphede null.
// Kullanıcı hangi dilde yazarsa yazsın tanınır (ihracat pazarları); cevap sayfa dilinde (tr/en/de) verilir.

export type SohbetTuru = "selam" | "hal" | "tesekkur" | "veda" | "onay" | "tanit";

/** Küçük harf, aksan/işaret yok, noktalama boşluk, 3+ yinelenen harf tek ("merhabaaa" -> "merhaba"). Her yazı sistemi korunur. */
function sade(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/ə/g, "e")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/(\p{L})\1{2,}/gu, "$1")
    .trim();
}

const KALIP: Record<SohbetTuru, string[]> = {
  selam: [
    // tr
    "merhaba", "merhabalar", "meraba", "mrb", "mrhb", "selam", "selamlar", "slm", "sa", "selamun aleykum",
    "selamunaleykum", "selamın aleyküm", "iyi günler", "günaydın", "iyi akşamlar", "kolay gelsin", "hayırlı işler",
    // en
    "hi", "hello", "hey", "heya", "hiya", "howdy", "yo", "greetings", "good morning", "good afternoon", "good evening",
    "good day", "morning",
    // de
    "hallo", "servus", "moin", "grüß gott", "grüezi", "grüß dich", "guten tag", "guten morgen", "guten abend", "tag",
    // fr, es, it, pt
    "bonjour", "bonsoir", "salut", "coucou", "hola", "buenos días", "buenas tardes", "buenas", "ciao", "buongiorno",
    "buonasera", "salve", "olá", "oi", "bom dia", "boa tarde",
    // nl, sv, da, no, fi, et, lv, lt
    "hoi", "goedemorgen", "goedemiddag", "goedenavond", "hej", "hallå", "god morgon", "tjena", "hei", "god morgen",
    "goddag", "moi", "terve", "huomenta", "tere", "sveiki", "labdien", "labas", "laba diena",
    // pl, cs, sk, hu, ro, sr/hr/bs, sl, bg
    "cześć", "dzień dobry", "witam", "ahoj", "dobrý den", "dobrý deň", "nazdar", "szia", "sziasztok", "jó napot",
    "bună", "bună ziua", "zdravo", "dobar dan", "bok", "živjo", "dober dan", "здравей", "здравейте", "добър ден",
    // ru, uk, el
    "привет", "здравствуйте", "здравствуй", "здрасте", "добрый день", "доброе утро", "добрый вечер", "привіт",
    "добрий день", "вітаю", "γεια", "γεια σας", "γεια σου", "καλημέρα", "καλησπέρα",
    // ar, fa, he, az, kk, uz, ka, hi
    "مرحبا", "اهلا", "أهلا وسهلا", "السلام عليكم", "سلام", "صباح الخير", "مساء الخير", "درود", "שלום", "salam",
    "sabahınız xeyir", "сәлем", "salem", "assalomu alaykum", "salom", "გამარჯობა", "नमस्ते", "namaste",
    // zh, ja, ko, id/ms, vi, th
    "你好", "您好", "早上好", "嗨", "こんにちは", "おはよう", "おはようございます", "こんばんは", "안녕하세요", "안녕",
    "halo", "hai", "selamat pagi", "selamat siang", "selamat sore", "xin chào", "chào", "สวัสดี",
  ],
  hal: [
    "nasılsın", "nasılsınız", "naber", "ne haber", "nbr", "nasıl gidiyor", "iyi misin", "how are you", "how r u",
    "how are u", "hows it going", "how is it going", "whats up", "what s up", "wassup", "sup", "wie gehts",
    "wie geht s", "wie geht es dir", "wie geht es ihnen", "ça va", "comment ça va", "comment allez vous", "qué tal",
    "cómo estás", "cómo está", "come stai", "come va", "tudo bem", "como vai", "hoe gaat het", "jak się masz",
    "co słychać", "как дела", "как ты", "كيف حالك", "nasılsan",
  ],
  tesekkur: [
    // tr, az
    "teşekkürler", "teşekkür ederim", "teşekkür ederiz", "teşekkür", "çok teşekkürler", "çok teşekkür ederim", "tşk",
    "tşkler", "tsk", "sağ ol", "sağol", "sağ olun", "sağolun", "eyvallah", "mersi", "teşəkkür edirəm", "çox sağ ol",
    // en
    "thanks", "thank you", "thank u", "thankyou", "thank you so much", "thank you very much", "thanks a lot",
    "thanks so much", "many thanks", "thx", "thnx", "ty", "tysm", "cheers", "appreciated", "much appreciated",
    // de, fr, es, it, pt, nl
    "danke", "danke schön", "dankeschön", "danke sehr", "vielen dank", "besten dank", "herzlichen dank", "merci",
    "merci beaucoup", "gracias", "muchas gracias", "grazie", "grazie mille", "obrigado", "obrigada", "muito obrigado",
    "valeu", "dank je", "dank u", "dankjewel", "bedankt",
    // pl, cs, sk, hu, ro, sr/hr, bg, ru, uk, el
    "dziękuję", "dzięki", "děkuji", "díky", "ďakujem", "köszönöm", "köszi", "mulțumesc", "multumesc", "hvala",
    "hvala vam", "благодаря", "спасибо", "большое спасибо", "благодарю", "дякую", "ευχαριστώ",
    // ar, fa, he, sv, da, no, fi, et, lt, lv
    "شكرا", "شكرا جزيلا", "مشكور", "ممنون", "مرسی", "متشکرم", "תודה", "tack", "tack så mycket", "tak", "mange tak",
    "takk", "tusen takk", "kiitos", "aitäh", "ačiū", "paldies",
    // zh, ja, ko, id/ms, vi, hi, th
    "谢谢", "多谢", "感谢", "ありがとう", "ありがとうございます", "감사합니다", "고맙습니다", "terima kasih", "makasih",
    "cảm ơn", "धन्यवाद", "shukriya", "ขอบคุณ",
  ],
  veda: [
    "görüşürüz", "görüşmek üzere", "hoşça kal", "hoşçakal", "hoşça kalın", "bay bay", "iyi geceler", "iyi çalışmalar",
    "bye", "bye bye", "goodbye", "good bye", "see you", "see ya", "see you later", "cya", "good night",
    "have a nice day", "have a good day", "take care", "tschüss", "tschüs", "auf wiedersehen", "bis bald",
    "bis später", "gute nacht", "schönen tag", "au revoir", "à bientôt", "bonne journée", "bonne nuit", "adiós",
    "hasta luego", "hasta pronto", "arrivederci", "a presto", "tchau", "até logo", "adeus", "doei", "tot ziens",
    "do widzenia", "na razie", "пока", "до свидания", "مع السلامة", "وداعا", "αντίο", "la revedere", "viszlát",
    "hej då", "再见", "拜拜", "さようなら", "じゃあね", "안녕히 계세요",
  ],
  onay: [
    "tamam", "tamamdır", "tmm", "ok", "okey", "okay", "oke", "k", "kk", "peki", "anladım", "anlaşıldı", "süper",
    "harika", "güzel", "olur", "got it", "alright", "all right", "cool", "great", "nice", "perfect", "understood",
    "i see", "noted", "awesome", "alles klar", "verstanden", "super", "prima", "gut", "passt", "d accord", "parfait",
    "compris", "vale", "de acuerdo", "perfecto", "entendido", "genial", "va bene", "perfetto", "capito", "certo",
    "beleza", "entendi", "perfeito", "begrepen", "dobrze", "rozumiem", "хорошо", "понятно", "ок", "ладно", "حسنا",
    "تمام",
  ],
  tanit: [
    "kimsin", "sen kimsin", "nesin", "sen nesin", "yardım", "yardım et", "yardım edin", "ne yapabilirsin",
    "neler yapabilirsin", "orada mısın", "kimse var mı", "who are you", "what are you", "help", "help me",
    "i need help", "what can you do", "are you a bot", "are you human", "are you there", "anyone there", "wer bist du",
    "hilfe", "was kannst du", "bist du ein bot", "bist du da", "aide", "qui es tu", "ayuda", "quién eres", "aiuto",
    "ajuda", "pomoc", "помощь", "помогите", "кто ты", "مساعدة",
  ],
};

/** Tek başına sohbet sayılmayan ama kalıba eşlik edebilen sözcükler ("merhaba asistan", "thanks again"). */
const EK = [
  "bot", "asistan", "assistant", "assistent", "dear", "sir", "madam", "abi", "hocam", "usta", "kardeşim", "kanka",
  "again", "tekrar", "everyone", "herkese", "all", "guys", "arkadaşlar", "friend", "oh", "ah", "well", "ve", "and",
  "und", "et", "too", "also", "you too", "size de", "sana da", "dir auch", "ihnen auch", "lütfen", "please", "bitte",
  "there", "very much", "a lot", "so much", "çok", "sehr", "mal",
].map(sade);

/** Boşluk kullanmayan yazılar: kalıp sözcük sınırı olmadan da birleşebilir ("你好谢谢"). */
const BOSLUKSUZ = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]$/u;

const SIRA: SohbetTuru[] = ["veda", "tesekkur", "tanit", "hal", "selam", "onay"];
const KALIPLAR: { k: string; tur: SohbetTuru | null }[] = [
  ...SIRA.flatMap((tur) => KALIP[tur].map((k) => ({ k: sade(k), tur }))),
  ...EK.map((k) => ({ k, tur: null as SohbetTuru | null })),
]
  .filter((x) => x.k.length > 0)
  // uzun kalıp önce: "thank you very much" "thank you"dan önce denenir
  .sort((a, b) => b.k.length - a.k.length);

const EN_COK_SOZCUK = 10;
const EN_COK_KARAKTER = 80;

/**
 * Mesajın TAMAMI sohbet kalıplarından oluşuyorsa türünü döndürür; aksi halde null (soru asistana gider).
 * Birden çok tür varsa öncelik: veda > teşekkür > tanıtım > hal > selam > onay ("ok thanks bye" -> veda).
 */
export function sohbetCumlesi(metin: string): SohbetTuru | null {
  if (metin.length > EN_COK_KARAKTER) return null;
  const s = sade(metin);
  if (s === "") return /\p{Extended_Pictographic}/u.test(metin) ? "onay" : null; // yalnız 👍 / 🙏
  if (/\p{N}/u.test(s)) return null; // sayı (hata kodu, model) her zaman asistana
  if (s.split(" ").length > EN_COK_SOZCUK) return null;

  // Dinamik programlama: s'nin tamamı kalıplarla örtülebiliyor mu; bulunan türler kaydedilir.
  const n = s.length;
  const ulasti: (Set<SohbetTuru> | null)[] = new Array(n + 1).fill(null);
  ulasti[0] = new Set();
  for (let i = 0; i < n; i++) {
    const gelen = ulasti[i];
    if (!gelen) continue;
    if (s[i] === " ") {
      ulasti[i + 1] = birlestir(ulasti[i + 1], gelen);
      continue;
    }
    for (const { k, tur } of KALIPLAR) {
      if (!s.startsWith(k, i)) continue;
      const son = i + k.length;
      // Sözcük sınırı: kalıptan sonra boşluk ya da metin sonu (boşluksuz yazılarda gerekmez).
      if (son < n && s[son] !== " " && !BOSLUKSUZ.test(k)) continue;
      const yeni = new Set(gelen);
      if (tur) yeni.add(tur);
      ulasti[son] = birlestir(ulasti[son], yeni);
    }
  }
  const son = ulasti[n];
  if (!son || son.size === 0) return null; // yalnız ek sözcük ("bot", "please") sohbet sayılmaz
  return SIRA.find((t) => son.has(t)) ?? null;
}

function birlestir(a: Set<SohbetTuru> | null, b: Set<SohbetTuru>): Set<SohbetTuru> {
  if (!a) return new Set(b);
  for (const t of b) a.add(t);
  return a;
}
