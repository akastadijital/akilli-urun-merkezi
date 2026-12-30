// Sahip: A. Sayfa dilleri (tr/en/de) dışındaki operatör dilleri: tanıma, dil denetimi ve sabit emniyet/aktarma metinleri.
// Sabit metinler LLM'e çevirtilmez (LLM düşse de operatör uyarıyı kendi dilinde okur). Cevap metni cok-dilli.ts'te çevrilir.
import { normalize, trHarf } from "./text";

/** Sabit metni olan diller. Öbür diller de cevaplanır; sabit metin İngilizce kalır. */
export type EkDil = "fr" | "es" | "it" | "pl" | "ru" | "ar";
export const EK_DILLER: EkDil[] = ["fr", "es", "it", "pl", "ru", "ar"];
export const ekDilMi = (d: string): d is EkDil => (EK_DILLER as string[]).includes(d);

export interface SabitMetin {
  /** Kırmızı uyarının sabit başı ("⚠ …:") */
  riskOnek: string;
  risk: string;
  handoff: string;
  atlatma: string;
  atlatmaGovde: string;
  denendi: string;
  teknikSorun: string;
  hizSiniri: string;
  clarify: string;
  teshis: string;
  teshisHicbiri: string;
  soruOnek: string;
  /** Çeviri denetimden geçmedi: cevap kılavuzun dilinde gösterilir. */
  ceviriOlmadi: string;
  /** Çevirisi denetimden geçmeyen tek satırın başı; ardından satır kılavuzun dilinde gelir. */
  ozgunSatir: string;
}

export const SABIT: Record<EkDil, SabitMetin> = {
  fr: {
    riskOnek: "⚠ AVERTISSEMENT DE SÉCURITÉ :",
    risk: "⚠ AVERTISSEMENT DE SÉCURITÉ : cette intervention peut être dangereuse (électricité, pression, pièces en mouvement, dispositifs de sécurité). Ne l'effectuez pas sans technicien qualifié.",
    handoff: "Je n'ai pas trouvé la réponse dans la notice. Pour ne pas vous induire en erreur, je ne fais pas de suppositions ; contactez le service après-vente agréé.",
    atlatma: "⚠ AVERTISSEMENT DE SÉCURITÉ : Non. Les dispositifs de sécurité (protecteurs, capteurs, interrupteurs, arrêt d'urgence) ne doivent être ni désactivés, ni pontés, ni démontés, même pour un court instant.",
    atlatmaGovde: "Je ne donne aucune instruction pour cela. Arrêtez la machine ; seul un technicien qualifié peut réparer cette panne. Contactez le service après-vente agréé et signalez si la production est à l'arrêt.",
    denendi: "Vous avez déjà essayé ces étapes et le problème persiste ; je ne répète pas la même liste. N'intervenez plus sur la machine et contactez le service après-vente agréé.",
    teknikSorun: "Un problème technique m'empêche de préparer une réponse pour le moment. Pour ne pas vous induire en erreur, je ne fais pas de suppositions ; réessayez un peu plus tard ou contactez le service après-vente agréé.",
    hizSiniri: "Vous avez posé trop de questions. Réessayez un peu plus tard ou contactez le service après-vente agréé.",
    clarify: "Plusieurs chapitres de la notice peuvent correspondre. Lequel est le plus proche de votre situation ?",
    teshis: "Je n'ai pas trouvé de réponse directe dans la notice. Votre problème concerne-t-il l'un des chapitres ci-dessous ? Si aucun ne correspond, je vous oriente vers le service après-vente agréé.",
    teshisHicbiri: "Aucun ne correspond, service après-vente agréé",
    soruOnek: "Pour vous donner les bonnes étapes, j'ai besoin d'une précision :",
    ceviriOlmadi: "Je n'ai pas pu traduire cette réponse de façon fiable. Voici le texte dans la langue de la notice :",
    ozgunSatir: "Non traduit, dans la langue de la notice :",
  },
  es: {
    riskOnek: "⚠ ADVERTENCIA DE SEGURIDAD:",
    risk: "⚠ ADVERTENCIA DE SEGURIDAD: este trabajo puede ser peligroso (electricidad, presión, piezas en movimiento, dispositivos de seguridad). No lo realice sin un técnico cualificado.",
    handoff: "No he encontrado la respuesta en el manual. Para no inducirle a error, no hago suposiciones; contacte con el servicio técnico autorizado.",
    atlatma: "⚠ ADVERTENCIA DE SEGURIDAD: No. Los dispositivos de seguridad (resguardos, sensores, interruptores, parada de emergencia) no se deben desactivar, puentear ni desmontar, ni siquiera por poco tiempo.",
    atlatmaGovde: "No doy instrucciones para eso. Pare la máquina; esta avería solo la puede reparar un técnico cualificado. Contacte con el servicio técnico autorizado e indique si la producción está parada.",
    denendi: "Ya ha probado estos pasos y el problema continúa; no repito la misma lista. No siga interviniendo en la máquina y contacte con el servicio técnico autorizado.",
    teknikSorun: "Ahora mismo no puedo preparar una respuesta por un problema técnico. Para no inducirle a error, no hago suposiciones; inténtelo de nuevo más tarde o contacte con el servicio técnico autorizado.",
    hizSiniri: "Ha hecho demasiadas preguntas. Inténtelo de nuevo más tarde o contacte con el servicio técnico autorizado.",
    clarify: "Hay varios apartados del manual que podrían encajar. ¿Cuál se acerca más a su situación?",
    teshis: "No he encontrado una respuesta directa en el manual. ¿Su problema está relacionado con alguno de estos apartados? Si ninguno encaja, le remito al servicio técnico autorizado.",
    teshisHicbiri: "Ninguno encaja, servicio técnico autorizado",
    soruOnek: "Para darle los pasos correctos, necesito preguntarle una cosa:",
    ceviriOlmadi: "No he podido traducir esta respuesta de forma fiable. Este es el texto en el idioma del manual:",
    ozgunSatir: "Sin traducir, en el idioma del manual:",
  },
  it: {
    riskOnek: "⚠ AVVERTENZA DI SICUREZZA:",
    risk: "⚠ AVVERTENZA DI SICUREZZA: questo intervento può essere pericoloso (elettricità, pressione, parti in movimento, dispositivi di sicurezza). Non eseguirlo senza un tecnico qualificato.",
    handoff: "Non ho trovato la risposta nel manuale. Per non fornire indicazioni sbagliate, non faccio supposizioni; contatti l'assistenza autorizzata.",
    atlatma: "⚠ AVVERTENZA DI SICUREZZA: No. I dispositivi di sicurezza (ripari, sensori, interruttori, arresto di emergenza) non devono essere disattivati, ponticellati o smontati, nemmeno per poco tempo.",
    atlatmaGovde: "Non fornisco istruzioni per questo. Arresti la macchina; questo guasto può essere riparato solo da un tecnico qualificato. Contatti l'assistenza autorizzata e segnali se la produzione è ferma.",
    denendi: "Ha già provato questi passaggi e il problema continua; non ripeto lo stesso elenco. Non intervenga oltre sulla macchina e contatti l'assistenza autorizzata.",
    teknikSorun: "Al momento non posso preparare una risposta a causa di un problema tecnico. Per non fornire indicazioni sbagliate, non faccio supposizioni; riprovi più tardi o contatti l'assistenza autorizzata.",
    hizSiniri: "Ha fatto troppe domande. Riprovi più tardi o contatti l'assistenza autorizzata.",
    clarify: "Nel manuale ci sono più capitoli che potrebbero corrispondere. Quale si avvicina di più alla sua situazione?",
    teshis: "Non ho trovato una risposta diretta nel manuale. Il problema riguarda uno di questi capitoli? Se nessuno corrisponde, la indirizzo all'assistenza autorizzata.",
    teshisHicbiri: "Nessuno corrisponde, assistenza autorizzata",
    soruOnek: "Per indicarle i passaggi corretti, devo chiederle una cosa:",
    ceviriOlmadi: "Non è stato possibile tradurre questa risposta in modo affidabile. Ecco il testo nella lingua del manuale:",
    ozgunSatir: "Non tradotto, nella lingua del manuale:",
  },
  pl: {
    riskOnek: "⚠ OSTRZEŻENIE:",
    risk: "⚠ OSTRZEŻENIE: ta czynność może być niebezpieczna (prąd elektryczny, ciśnienie, ruchome części, urządzenia ochronne). Nie wykonuj jej bez wykwalifikowanego technika.",
    handoff: "W instrukcji nie ma odpowiedzi na to pytanie. Nie zgaduję, żeby nie wprowadzić w błąd; skontaktuj się z autoryzowanym serwisem.",
    atlatma: "⚠ OSTRZEŻENIE: Nie. Urządzeń ochronnych (osłon, czujników, wyłączników, zatrzymania awaryjnego) nie wolno wyłączać, mostkować ani demontować, nawet na krótko.",
    atlatmaGovde: "Nie wyjaśnię, jak to zrobić. Zatrzymaj maszynę; tę usterkę może usunąć tylko wykwalifikowany technik. Skontaktuj się z autoryzowanym serwisem i zgłoś, jeśli produkcja stoi.",
    denendi: "Te kroki zostały już wykonane, a problem nadal występuje; nie powtarzam tej samej listy. Nie ingeruj dalej w maszynę i skontaktuj się z autoryzowanym serwisem.",
    teknikSorun: "Z powodu problemu technicznego nie mogę teraz przygotować odpowiedzi. Nie zgaduję, żeby nie wprowadzić w błąd; spróbuj ponownie później lub skontaktuj się z autoryzowanym serwisem.",
    hizSiniri: "Zadano zbyt wiele pytań. Spróbuj ponownie później lub skontaktuj się z autoryzowanym serwisem.",
    clarify: "W instrukcji jest kilka rozdziałów, które mogą pasować. Który jest najbliższy Twojej sytuacji?",
    teshis: "W instrukcji nie ma bezpośredniej odpowiedzi. Czy problem dotyczy jednego z poniższych rozdziałów? Jeśli żaden nie pasuje, skieruję Cię do autoryzowanego serwisu.",
    teshisHicbiri: "Żaden nie pasuje, autoryzowany serwis",
    soruOnek: "Żeby podać właściwe kroki, muszę o coś zapytać:",
    ceviriOlmadi: "Nie udało się wiarygodnie przetłumaczyć tej odpowiedzi. Oto tekst w języku instrukcji:",
    ozgunSatir: "Nieprzetłumaczone, w języku instrukcji:",
  },
  ru: {
    riskOnek: "⚠ ПРЕДУПРЕЖДЕНИЕ:",
    risk: "⚠ ПРЕДУПРЕЖДЕНИЕ: эта работа может быть опасной (электричество, давление, движущиеся части, защитные устройства). Не выполняйте её без квалифицированного специалиста.",
    handoff: "В руководстве нет ответа на этот вопрос. Чтобы не ввести вас в заблуждение, я не строю догадок; обратитесь в авторизованный сервис.",
    atlatma: "⚠ ПРЕДУПРЕЖДЕНИЕ: Нет. Защитные устройства (ограждения, датчики, выключатели, аварийный останов) нельзя отключать, шунтировать или снимать даже на короткое время.",
    atlatmaGovde: "Инструкций для этого я не даю. Остановите машину; эту неисправность может устранить только квалифицированный специалист. Обратитесь в авторизованный сервис и сообщите, если производство стоит.",
    denendi: "Вы уже выполнили эти шаги, но проблема осталась; я не повторяю тот же список. Больше не пытайтесь устранить неисправность самостоятельно и обратитесь в авторизованный сервис.",
    teknikSorun: "Из-за технической проблемы я сейчас не могу подготовить ответ. Чтобы не ввести вас в заблуждение, я не строю догадок; попробуйте позже или обратитесь в авторизованный сервис.",
    hizSiniri: "Слишком много вопросов. Попробуйте позже или обратитесь в авторизованный сервис.",
    clarify: "В руководстве есть несколько подходящих разделов. Какой ближе всего к вашей ситуации?",
    teshis: "В руководстве нет прямого ответа. Относится ли проблема к одному из этих разделов? Если ни один не подходит, я направлю вас в авторизованный сервис.",
    teshisHicbiri: "Ни один не подходит, авторизованный сервис",
    soruOnek: "Чтобы дать правильные шаги, мне нужно уточнить одно:",
    ceviriOlmadi: "Не удалось надёжно перевести этот ответ. Вот текст на языке руководства:",
    ozgunSatir: "Не переведено, на языке руководства:",
  },
  ar: {
    riskOnek: "⚠ تحذير سلامة:",
    risk: "⚠ تحذير سلامة: قد يكون هذا العمل خطرًا (كهرباء، ضغط، أجزاء متحركة، تجهيزات السلامة). لا تنفّذه من دون فني مؤهل.",
    handoff: "لم أجد الإجابة في دليل التشغيل. لا أخمّن حتى لا أضلّلك؛ يُرجى التواصل مع مركز الخدمة المعتمد.",
    atlatma: "⚠ تحذير سلامة: لا. لا يجوز تعطيل تجهيزات السلامة (الأغطية الواقية، الحساسات، مفاتيح الأمان، زر التوقف الطارئ) أو تجاوزها أو فكّها، ولو لفترة قصيرة.",
    atlatmaGovde: "لن أقدّم أي خطوات لذلك. أوقف الآلة؛ لا يصلح هذا العطل إلا فني مؤهل. تواصل مع مركز الخدمة المعتمد وأخبرهم إذا كان الإنتاج متوقفًا.",
    denendi: "لقد جرّبت هذه الخطوات وما زالت المشكلة قائمة؛ لن أكرر القائمة نفسها. لا تحاول إصلاح الآلة أكثر من ذلك وتواصل مع مركز الخدمة المعتمد.",
    teknikSorun: "لا يمكنني إعداد إجابة الآن بسبب مشكلة تقنية. لا أخمّن حتى لا أضلّلك؛ حاول مرة أخرى لاحقًا أو تواصل مع مركز الخدمة المعتمد.",
    hizSiniri: "لقد طرحت أسئلة كثيرة جدًا. حاول مرة أخرى لاحقًا أو تواصل مع مركز الخدمة المعتمد.",
    clarify: "توجد في الدليل عدة أقسام قد تناسب حالتك. أيها أقرب إليها؟",
    teshis: "لم أجد في الدليل إجابة مباشرة. هل تتعلق المشكلة بأحد الأقسام التالية؟ إذا لم يناسبك أي منها فسأوجّهك إلى مركز الخدمة المعتمد.",
    teshisHicbiri: "لا شيء منها مناسب، مركز الخدمة المعتمد",
    soruOnek: "لأعطيك الخطوات الصحيحة أحتاج إلى توضيح واحد:",
    ceviriOlmadi: "تعذّرت ترجمة هذه الإجابة بشكل موثوق. إليك النص بلغة الدليل:",
    ozgunSatir: "غير مترجم، بلغة الدليل:",
  },
};

// ---- Dil tanıma ----

const YAZI: [RegExp, (t: string) => string][] = [
  [/\p{Script=Cyrillic}/gu, (t) => (/[іїєґ]/i.test(t) ? "uk" : /ъ/i.test(t) && !/[ыэё]/i.test(t) ? "bg" : "ru")],
  [/\p{Script=Arabic}/gu, (t) => (/[پچژگ]/.test(t) ? "fa" : "ar")],
  [/\p{Script=Greek}/gu, () => "el"],
  [/\p{Script=Hebrew}/gu, () => "he"],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/gu, () => "ja"],
  [/\p{Script=Han}/gu, () => "zh"],
  [/\p{Script=Hangul}/gu, () => "ko"],
  [/\p{Script=Devanagari}/gu, () => "hi"],
  [/\p{Script=Thai}/gu, () => "th"],
  [/\p{Script=Georgian}/gu, () => "ka"],
];

/** Latin yazılı dillerin sık, dile özgü sözcükleri (aksansız biçimleriyle eşleşir). tr/en/de ile ortak sözcük yok. */
const LATIN: Record<string, { sozcuk: string[]; harf?: RegExp }> = {
  fr: {
    sozcuk: "le la les une du des est et pas ne je il elle vous nous que qui quoi comment pourquoi ou avec pour dans sur sans mon ma mes votre ca cette ce peut puis faire fait plus marche demarre panne bonjour merci erreur bruit capteur ne quel quelle avez".split(" "),
    harf: /[œèêùûç]|\b(?:d|l|n|j|qu|s|c)['’]\p{L}/giu,
  },
  es: {
    sozcuk: "el la los las una del es y no se que como por porque donde con para en sin mi su esta este puedo puede hacer hace maquina funciona arranca ruido sensor gracias hola cuando cual tengo limpiar cambiar pero muy".split(" "),
    harf: /[ñ¿¡]/giu,
  },
  it: {
    sozcuk: "il lo la gli una del della e non si che come perche dove con per nel senza mio questo questa posso puo fare macchina funziona parte rumore ciao grazie quando quale ho sono pulire cambiare ma molto errore".split(" "),
  },
  pt: {
    sozcuk: "o os as uma do da e nao se que como por porque onde com para em sem meu minha esta este posso pode fazer maquina funciona liga ruido sensor obrigado ola quando qual tenho limpar trocar mas muito".split(" "),
    harf: /[ãõ]/giu,
  },
  pl: {
    sozcuk: "nie jest sie czy jak co dlaczego gdzie moge mozna mam na przez bez to ten ta maszyna maszyny maszyne dziala wlacza halas czujnik dziekuje czesc dzien dobry kiedy ktory wymienic wyczyscic ale bardzo blad oraz".split(" "),
    harf: /[ąęłńśźż]/giu,
  },
  nl: {
    sozcuk: "het een van niet de hoe wat waarom waar kan ik mijn op met voor bij deze dit moet doen werkt geluid bedankt wanneer welke heb schoonmaken vervangen maar maakt zijn en geen".split(" "),
  },
  ro: {
    sozcuk: "nu este si ce cum unde pot am pe cu fara la masina functioneaza porneste zgomot senzor multumesc cand care curat schimb dar foarte eroare trebuie sunt".split(" "),
    harf: /[ășțâ]/giu,
  },
  cs: { sozcuk: "neni je se jak co proc kde mohu muzu mam na pres bez ten ta stroj nefunguje hluk cidlo dekuji kdy ktery vymenit vycistit ale velmi chyba nejde".split(" "), harf: /[ěřů]/giu },
  hu: { sozcuk: "nem az egy hogyan mi miert hol van lehet ez gep mukodik zaj koszonom mikor melyik cserelni tisztitani hiba".split(" "), harf: /[őű]/giu },
};

export interface DilTahmini {
  dil: string | null;
  puan: number;
}

/** tr/en/de dışındaki dil tahmini: önce yazı sistemi, sonra Latin sözcükleri. `puan` LATIN sözcük/harf sayısıdır. */
export function yabanciDil(metin: string): DilTahmini {
  const harf = metin.match(/\p{L}/gu)?.length ?? 0;
  if (harf === 0) return { dil: null, puan: 0 };
  for (const [re, dil] of YAZI) {
    const n = metin.match(re)?.length ?? 0;
    if (n >= 2 && n / harf >= 0.3) return { dil: dil(metin), puan: 10 };
  }
  const sozcukler = normalize(metin).replace(/ł/g, "l").replace(/['’]/g, " ").match(/[a-z]+/g) ?? [];
  const puanlar = Object.entries(LATIN).map(([dil, d]) => {
    const kume = new Set(d.sozcuk);
    return { dil, puan: sozcukler.filter((s) => kume.has(s)).length + (d.harf ? (metin.match(d.harf)?.length ?? 0) * 1.5 : 0) };
  });
  puanlar.sort((a, b) => b.puan - a.puan);
  const [ilk, ikinci] = puanlar;
  if (ilk.puan < 1) return { dil: null, puan: 0 };
  // Yakın akraba diller (es/pt/it) karışırsa dil belirsizdir: LLM karar verir.
  return ilk.puan - ikinci.puan >= 1 ? ilk : { dil: null, puan: ilk.puan };
}

/** Olumsuzluk/yasak izleri: kaynakta yasak varsa çeviride de olmalı ("do not" → "ne … pas"). Bilinmeyen dilde denetlenmez. */
const sozcuk = (kalip: string) => new RegExp(`(?<!\\p{L})(?:${kalip})(?!\\p{L})`, "iu");
export const OLUMSUZ: Record<string, RegExp> = {
  tr: trHarf(/(?<!\p{L})(?:değil\p{L}*|asla|hayır|yasak\p{L}*|kesinlikle|olmadan|yok\p{L}*)(?!\p{L})|\p{L}m[ae](?:y[ıi]n|m[ae]l[ıi]|z|d[ıi]|d[ae]n|m[ae]k|m[ae]s[ıi]|y[ıi]p)|\p{L}m[ıiuü]yor|\p{L}s[ıiuü]z(?!\p{L})/iu),
  en: /\b(?:not|never|no|without|cannot|avoid|prohibit\w*|forbid\w*)\b|n['’]t\b/i,
  de: sozcuk("nicht|kein\\p{L}*|nie|niemals|ohne|verboten|unzulässig|untersagt|vermeiden"),
  fr: /(?<!\p{L})(?:(?:ne|pas|jamais|aucun\p{L}*|sans|ni|non|interdi\p{L}*|évite\p{L}*)(?!\p{L})|n['’])/iu,
  es: sozcuk("no|nunca|jamás|sin|ni|ningun\\p{L}*|ningún|prohibid\\p{L}*|evite\\p{L}*"),
  it: sozcuk("non|mai|senza|né|nessun\\p{L}*|vietat\\p{L}*|evit\\p{L}*"),
  pt: sozcuk("não|nunca|jamais|sem|nem|nenhum\\p{L}*|proibid\\p{L}*|evite\\p{L}*"),
  pl: sozcuk("nie|nigdy|bez|ani|żadn\\p{L}*|zabron\\p{L}*|zakaz\\p{L}*|unikaj\\p{L}*"),
  ru: sozcuk("не|нет|нельзя|никогда|без|ни|запрещ\\p{L}*|избегайте"),
  uk: sozcuk("не|ні|ніколи|без|заборон\\p{L}*|уникайте"),
  ar: /(?:لا|لم|لن|ليس|غير|دون|عدم|ممنوع|يمنع|يُمنع|يحظر|يُحظر|تجنب|تجنّب)/u,
  nl: sozcuk("niet|geen|nooit|zonder|verboden|noch|vermijd\\p{L}*"),
  ro: sozcuk("nu|niciodat\\p{L}*|fără|nici|interzis\\p{L}*|evita\\p{L}*"),
  cs: sozcuk("ne\\p{L}*|nikdy|bez|zákaz\\p{L}*|zakáz\\p{L}*|žádn\\p{L}*"),
  sk: sozcuk("ne\\p{L}*|nie|nikdy|bez|zákaz\\p{L}*|zakáz\\p{L}*|žiadn\\p{L}*"),
  sv: sozcuk("inte|aldrig|ingen|inget|utan|förbjud\\p{L}*|undvik"),
  da: sozcuk("ikke|aldrig|ingen|intet|uden|forbudt|undgå"),
  no: sozcuk("ikke|aldri|ingen|uten|forbudt|unngå"),
  fi: /(?<!\p{L})(?:älä|älkää|ei|eivät|et|en|koskaan|ilman|kielletty)(?!\p{L})/iu,
  bg: sozcuk("не|никога|без|забран\\p{L}*|избягвайте"),
  sr: sozcuk("не|никада|без|забрањ\\p{L}*|ne\\p{L}*|nikad\\p{L}*|bez|zabranj\\p{L}*"),
  hr: sozcuk("ne\\p{L}*|nikad\\p{L}*|bez|zabranj\\p{L}*"),
  bs: sozcuk("ne\\p{L}*|nikad\\p{L}*|bez|zabranj\\p{L}*"),
  el: sozcuk("μην|μη|δεν|ποτέ|χωρίς|απαγορεύ\\p{L}*"),
  he: sozcuk("לא|אל|אין|לעולם|ללא|בלי|אסור"),
  fa: /(?:نکنید|نباید|هرگز|ممنوع|بدون|نیست|(?<!\p{L})ن\p{L}+ید(?!\p{L}))/u,
  zh: /[不勿禁无無未]|(?<![特分区區])[别別]/u,
  ja: /(?:ない|ません|禁止|(?<![必まは])ず(?!つ)|決して)/u,
  ko: /(?:마십시오|마세요|지 않|금지|안 |없|아니|못)/u,
  vi: sozcuk("không|đừng|cấm|chớ|chưa"),
  id: sozcuk("jangan|tidak|dilarang|tanpa|bukan"),
  hi: /(?:नहीं|बिना|निषिद्ध|(?<![\p{L}\p{M}])(?:न|मत)(?![\p{L}\p{M}]))/u,
  hu: sozcuk("nem|ne|soha|nélkül|tilos|sem|kerülje"),
};
/** Arayüz metni İngilizce kalan dillerde uyarı şeridinin başı (cümlenin kalanı çevrilir). */
export const RISK_ONEK: Record<string, string> = {
  pt: "⚠ AVISO DE SEGURANÇA:", ro: "⚠ AVERTISMENT DE SIGURANȚĂ:", nl: "⚠ VEILIGHEIDSWAARSCHUWING:", cs: "⚠ BEZPEČNOSTNÍ VAROVÁNÍ:",
  sk: "⚠ BEZPEČNOSTNÉ VAROVANIE:", hu: "⚠ BIZTONSÁGI FIGYELMEZTETÉS:", bg: "⚠ ПРЕДУПРЕЖДЕНИЕ ЗА БЕЗОПАСНОСТ:", uk: "⚠ ПОПЕРЕДЖЕННЯ:",
  el: "⚠ ΠΡΟΕΙΔΟΠΟΙΗΣΗ ΑΣΦΑΛΕΙΑΣ:", sr: "⚠ БЕЗБЕДНОСНО УПОЗОРЕЊЕ:", hr: "⚠ SIGURNOSNO UPOZORENJE:", bs: "⚠ SIGURNOSNO UPOZORENJE:",
  sv: "⚠ SÄKERHETSVARNING:", da: "⚠ SIKKERHEDSADVARSEL:", no: "⚠ SIKKERHETSADVARSEL:", fi: "⚠ TURVALLISUUSVAROITUS:",
  fa: "⚠ هشدار ایمنی:", he: "⚠ אזהרת בטיחות:", zh: "⚠ 安全警告：", ja: "⚠ 安全上の警告：", ko: "⚠ 안전 경고:", vi: "⚠ CẢNH BÁO AN TOÀN:", id: "⚠ PERINGATAN KESELAMATAN:",
  hi: "⚠ सुरक्षा चेतावनी:", th: "⚠ คำเตือนด้านความปลอดภัย:", ka: "⚠ უსაფრთხოების გაფრთხილება:",
};

/**
 * "might not be plugged in" (olmayabilir) ile "must not be" (olmamalı) karışması: çeviride yasak kipi. Kaynak yalnızca olasılık
 * söylüyorsa bu kip yanlıştır (canlı deneme v0.1.78: "may not be moving in the direction of the arrow" -> "darf sich nicht … drehen").
 */
export const YASAK_KIPI: Record<string, RegExp> = {
  tr: trHarf(/m[ae]m[ae]l[ıi]|yasak|m[ae]y[ıi]n|m[ae]z(?!\p{L})/iu),
  en: /\b(?:must not|mustn['’]t|should(?: not|n['’]t)|do not|don['’]t|never|shall not|not allowed|prohibited|forbidden)\b/iu,
  de: /(?<!\p{L})(?:darf|dürfen|verboten|untersagt|unzulässig|keinesfalls|niemals|auf keinen fall|soll(?:te|ten|en)?(?= .{0,60}nicht))(?!\p{L})/iu,
  fr: /(?<!\p{L})(?:ne (?:doi\p{L}+|dev\p{L}+|faut|peu\p{L}+ pas être)|(?<!(?:peut|peuvent|pourrait|pourraient|risque de|risquent de) )ne pas \p{L}+(?:er|ir|re)|interdit\p{L}*|défense de)(?!\p{L})/iu,
  es: /(?<!\p{L})(?:no (?:se )?deb\p{L}+|nunca|prohibid\p{L}*)(?!\p{L})/iu,
  it: /(?<!\p{L})(?:non (?:si )?(?:dev\p{L}+|dov\p{L}+)|vietat\p{L}*|proibit\p{L}*)(?!\p{L})/iu,
  pl: /(?<!\p{L})(?:nie (?:wolno|należy|można|powin\p{L}+)|zabron\p{L}*|zabran\p{L}*|zakaz\p{L}*|niedozwolon\p{L}*)(?!\p{L})/iu,
  ru: /(?<!\p{L})(?:нельзя|не (?:долж\p{L}+|следует|допуска\p{L}+|разреша\p{L}+)|запре\p{L}*)(?!\p{L})/iu,
  ar: /لا (?:يجوز|تجوز|يجب|ينبغي)|يجب ألا|ممنوع|محظور|يُحظر|يُمنع|يمنع (?:استخدام|فتح|تشغيل|لمس)/iu,
  pt: /(?<!\p{L})(?:não (?:se )?dev\p{L}+|proibid\p{L}*)(?!\p{L})/iu,
  ro: /(?<!\p{L})(?:nu (?:trebuie|este permis\p{L}*)|interzis\p{L}*)(?!\p{L})/iu,
  nl: /(?<!\p{L})(?:mag|mogen|verboden)(?!\p{L})/iu,
  cs: /(?<!\p{L})(?:nesm\p{L}+|zak[aá]z\p{L}*)(?!\p{L})/iu,
  sk: /(?<!\p{L})(?:nesm\p{L}+|zak[aá]z\p{L}*)(?!\p{L})/iu,
  hu: /(?<!\p{L})(?:tilos|nem szabad)(?!\p{L})/iu,
  bg: /(?<!\p{L})(?:не (?:бива|трябва)|забран\p{L}*)(?!\p{L})/iu,
  uk: /(?<!\p{L})(?:не (?:можна|повин\p{L}+|слід)|заборон\p{L}*)(?!\p{L})/iu,
  el: /(?<!\p{L})(?:δεν πρέπει|απαγορ\p{L}*)(?!\p{L})/iu,
  sr: /(?<!\p{L})(?:не сме\p{L}*|забрањ\p{L}*|ne sm\p{L}+|zabranj\p{L}*)(?!\p{L})/iu,
  hr: /(?<!\p{L})(?:ne smi\p{L}+|zabranj\p{L}*)(?!\p{L})/iu,
  bs: /(?<!\p{L})(?:ne smi\p{L}+|zabranj\p{L}*)(?!\p{L})/iu,
};

/** Kaynakta (tr/en/de) açık olumsuzluk/yasak: çevirisi `OLUMSUZ` izi taşımalı. */
export const KAYNAK_YASAK: Record<"tr" | "en" | "de", RegExp> = {
  tr: trHarf(/m[ae](?:y[ıi]n(?:[ıi]z)?|m[ae]l[ıi]\p{L}*|z)(?!\p{L})|(?<!\p{L})(?:asla|hayır|yasaktır|değil\p{L}*)(?!\p{L})/iu),
  en: /\b(?:do not|don['’]t|never|must not|cannot|not|no longer)\b/i,
  de: sozcuk("nicht|niemals|nie|kein\\p{L}*"),
};

/** Latin olmayan yazı sistemi bekleniyorsa o yazının harfleri. */
export const YAZI_DENETIMI: Record<string, RegExp> = {
  ru: /\p{Script=Cyrillic}/gu,
  uk: /\p{Script=Cyrillic}/gu,
  bg: /\p{Script=Cyrillic}/gu,
  ar: /\p{Script=Arabic}/gu,
  fa: /\p{Script=Arabic}/gu,
  el: /\p{Script=Greek}/gu,
  he: /\p{Script=Hebrew}/gu,
  zh: /\p{Script=Han}/gu,
  ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu,
  ko: /\p{Script=Hangul}/gu,
  hi: /\p{Script=Devanagari}/gu,
  th: /\p{Script=Thai}/gu,
  ka: /\p{Script=Georgian}/gu,
};
