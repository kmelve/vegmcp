// The three plain-text emails of "one message when it opens" (alerts.ts), in the site's four
// languages: the confirmation, the message that the pass is open, and the note that the watch
// ended without it opening. Nothing here sends anything. No package imports.
//
// The confirmation is the only email sent while a watch lives, so it carries the stop link. The
// other two are sent as the row is deleted, so they say that instead: there is nothing left to stop.

export type AlertLang = "nb" | "en" | "pl" | "lt";
export const ALERT_LANGS: AlertLang[] = ["nb", "en", "pl", "lt"];

/** Links in emails always go here, never to a host a request named. */
export const SITE = "https://vegmcp.no";
/** The pass pages' addresses, as web/src/content/langs.ts has them (test/alerts.test.ts keeps the two the same). */
export const PASS_PATH: Record<AlertLang, string> = { nb: "/fjell/", en: "/en/pass/", pl: "/pl/przelecze/", lt: "/lt/perejos/" };
const LOCALE: Record<AlertLang, string> = { nb: "nb-NO", en: "en-GB", pl: "pl-PL", lt: "lt-LT" };

type State = "open" | "caution" | "convoy" | "intermittent_closures" | "closed" | "winter_closed" | "unknown";
/** The status words on the site's board (web/src/content/copy.ts, kept the same by test/alerts.test.ts). */
export const STATE_WORDS: Record<AlertLang, Record<State, string>> = {
  nb: { open: "Åpen", caution: "Åpen, varsel", convoy: "Kolonnekjøring", intermittent_closures: "Periodevis stengt", closed: "Stengt", winter_closed: "Vinterstengt", unknown: "Ukjent" },
  en: { open: "Open", caution: "Open, warning", convoy: "Convoy driving", intermittent_closures: "Closed at times", closed: "Closed", winter_closed: "Closed for winter", unknown: "Unknown" },
  pl: { open: "Otwarta", caution: "Otwarta, ostrzeżenie", convoy: "Jazda w konwoju", intermittent_closures: "Okresowo zamknięta", closed: "Zamknięta", winter_closed: "Zamknięta na zimę", unknown: "Nieznany" },
  lt: { open: "Atvira", caution: "Atvira, įspėjimas", convoy: "Važiavimas kolona", intermittent_closures: "Kartais uždaryta", closed: "Uždaryta", winter_closed: "Uždaryta žiemai", unknown: "Nežinoma" },
};
const word = (lang: AlertLang, state: string) => STATE_WORDS[lang][state as State] ?? STATE_WORDS[lang].unknown;

/** Date and time in Oslo, as the site writes them. */
export const alertTime = (at: Date, lang: AlertLang): string =>
  new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "Europe/Oslo", day: lang === "en" ? "numeric" : "2-digit", month: lang === "en" ? "short" : "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(at);

export interface MailPass {
  name: string;
  road: string;
  slug: string;
}
/** A status and when it was read. Null when there is no fresh read, so the email says that we don't know. */
export type StatusRead = { state: string; readAt: Date } | null;

interface Words {
  confirmSubject: (p: string) => string;
  confirm: (p: string, until: string, confirmUrl: string, stopUrl: string) => string[];
  openSubject: (p: string) => string;
  open: (p: string) => string;
  status: (state: string, readAt: string) => string;
  late: string;
  openEnd: string;
  endedSubject: (p: string) => string;
  ended: (p: string) => string;
  noStatus: string;
  endedEnd: string;
  page: (url: string) => string;
  check: string;
  source: string;
}

const WORDS: Record<AlertLang, Words> = {
  nb: {
    confirmSubject: (p) => `Bekreft varselet for ${p}`,
    confirm: (p, until, c, s) => [
      `Noen, trolig du, ba om én e-post når ${p} åpner. Åpne lenken og trykk på knappen for å starte varselet:\n${c}`,
      `Varselet varer til ${until}. Uten bekreftelse sender vi ikke mer, og adressen din slettes etter omtrent en time.`,
      `Stopp varselet og slett adressen din når som helst:\n${s}`,
    ],
    openSubject: (p) => `${p} er åpen`,
    open: (p) => `${p} er åpen, ifølge Statens vegvesen.`,
    status: (state, at) => `Status: ${state}. Lest ${at}.`,
    late: "Vi leser statusen hvert 15. minutt, så fjellovergangen kan ha åpnet opptil et kvarter før vi så det. Den kan stenge igjen på kort varsel.",
    openEnd: "Dette var den ene e-posten du ba om. Varselet er over, og vi sletter adressen din når denne er sendt.",
    endedSubject: (p) => `Varselet for ${p} er over`,
    ended: (p) => `Varselet for ${p} er over, og vi så ikke at den åpnet mens det varte.`,
    noStatus: "Vi har ikke fersk status akkurat nå, så vi vet ikke om den er åpen.",
    endedEnd: "Vi sender ikke mer, og vi sletter adressen din når denne er sendt. Vil du vente videre, ber du om et nytt varsel på siden til fjellovergangen.",
    page: (u) => `Siden til fjellovergangen:\n${u}`,
    check: "Sjekk https://www.vegvesen.no/trafikk/ eller ring 175 før du kjører.",
    source: "Kilde: Statens vegvesen, under Norsk lisens for offentlige data (NLOD): https://data.norge.no/nlod/no/2.0\nvegmcp er ikke tilknyttet Statens vegvesen.",
  },
  en: {
    confirmSubject: (p) => `Confirm your alert for ${p}`,
    confirm: (p, until, c, s) => [
      `Someone, probably you, asked for one email when ${p} opens. Open the link and press the button to start the alert:\n${c}`,
      `The alert lasts until ${until} Norwegian time. If you don't confirm, we send nothing more and delete your address after about an hour.`,
      `Stop the alert and delete your address at any time:\n${s}`,
    ],
    openSubject: (p) => `${p} is open`,
    open: (p) => `${p} is open, according to Statens vegvesen, the Norwegian Public Roads Administration.`,
    status: (state, at) => `Status: ${state}. Read ${at} Norwegian time.`,
    late: "We read the status every 15 minutes, so the pass may have opened up to a quarter of an hour before we saw it. It can close again at short notice.",
    openEnd: "This is the one email you asked for. The alert is over, and we delete your address once this is sent.",
    endedSubject: (p) => `Your alert for ${p} has ended`,
    ended: (p) => `Your alert for ${p} has ended, and we didn't see it open while the alert lasted.`,
    noStatus: "We have no fresh status right now, so we don't know whether it's open.",
    endedEnd: "We send nothing more and delete your address once this is sent. To keep waiting, ask for a new alert on the pass page.",
    page: (u) => `The pass page:\n${u}`,
    check: "Check https://www.vegvesen.no/trafikk/ or call 175 before you drive.",
    source: "Source: Statens vegvesen, under the Norwegian Licence for Open Government Data (NLOD): https://data.norge.no/nlod/en/2.0\nvegmcp is not affiliated with Statens vegvesen.",
  },
  pl: {
    confirmSubject: (p) => `Potwierdź powiadomienie: ${p}`,
    confirm: (p, until, c, s) => [
      `Ktoś, prawdopodobnie ty, poprosił o jeden e-mail, gdy przełęcz ${p} zostanie otwarta. Otwórz link i naciśnij przycisk, aby włączyć powiadomienie:\n${c}`,
      `Powiadomienie jest aktywne do ${until} czasu norweskiego. Bez potwierdzenia nie wyślemy nic więcej, a twój adres usuniemy po około godzinie.`,
      `W każdej chwili możesz wyłączyć powiadomienie i usunąć swój adres:\n${s}`,
    ],
    openSubject: (p) => `${p}: przełęcz jest otwarta`,
    open: (p) => `Przełęcz ${p} jest otwarta według Statens vegvesen, norweskiego urzędu dróg publicznych.`,
    status: (state, at) => `Stan: ${state}. Odczyt: ${at} czasu norweskiego.`,
    late: "Odczytujemy stan co 15 minut, więc przełęcz mogła zostać otwarta nawet kwadrans wcześniej. Może też zostać znów zamknięta w krótkim czasie.",
    openEnd: "To jedyny e-mail, o który poprosiłeś lub poprosiłaś. Powiadomienie wygasło, a twój adres usuniemy po wysłaniu tej wiadomości.",
    endedSubject: (p) => `Powiadomienie wygasło: ${p}`,
    ended: (p) => `Powiadomienie dla przełęczy ${p} wygasło. W tym czasie nie odnotowaliśmy jej otwarcia.`,
    noStatus: "Nie mamy teraz świeżych danych, więc nie wiemy, czy przełęcz jest otwarta.",
    endedEnd: "Nie wyślemy nic więcej, a twój adres usuniemy po wysłaniu tej wiadomości. Jeśli chcesz czekać dalej, poproś o nowe powiadomienie na stronie przełęczy.",
    page: (u) => `Strona przełęczy:\n${u}`,
    check: "Przed wyjazdem sprawdź https://www.vegvesen.no/trafikk/ lub zadzwoń pod 175.",
    source: "Źródło: Statens vegvesen, na norweskiej licencji otwartych danych publicznych (NLOD): https://data.norge.no/nlod/en/2.0\nvegmcp nie jest powiązany ze Statens vegvesen.",
  },
  lt: {
    confirmSubject: (p) => `Patvirtinkite pranešimą: ${p}`,
    confirm: (p, until, c, s) => [
      `Kažkas, tikriausiai jūs, paprašė vieno el. laiško, kai perėja ${p} bus atidaryta. Atverkite nuorodą ir paspauskite mygtuką, kad pranešimas būtų įjungtas:\n${c}`,
      `Pranešimas galioja iki ${until} Norvegijos laiku. Jei nepatvirtinsite, daugiau nieko nesiųsime, o jūsų adresą ištrinsime maždaug po valandos.`,
      `Pranešimą išjungti ir savo adresą ištrinti galite bet kada:\n${s}`,
    ],
    openSubject: (p) => `${p}: perėja atvira`,
    open: (p) => `Perėja ${p} atvira, Statens vegvesen (Norvegijos viešųjų kelių administracijos) duomenimis.`,
    status: (state, at) => `Būklė: ${state}. Nuskaityta ${at} Norvegijos laiku.`,
    late: "Būklę nuskaitome kas 15 minučių, todėl perėja galėjo būti atidaryta iki ketvirčio valandos anksčiau. Ji gali būti netikėtai vėl uždaryta.",
    openEnd: "Tai vienintelis laiškas, kurio prašėte. Pranešimas baigėsi, o išsiuntę šį laišką jūsų adresą ištrinsime.",
    endedSubject: (p) => `Pranešimas baigėsi: ${p}`,
    ended: (p) => `Perėjos ${p} pranešimas baigėsi. Per tą laiką nematėme, kad ji būtų atidaryta.`,
    noStatus: "Šiuo metu neturime naujų duomenų, todėl nežinome, ar perėja atvira.",
    endedEnd: "Daugiau nieko nesiųsime, o išsiuntę šį laišką jūsų adresą ištrinsime. Jei norite laukti toliau, perėjos puslapyje paprašykite naujo pranešimo.",
    page: (u) => `Perėjos puslapis:\n${u}`,
    check: "Prieš važiuodami pasitikrinkite https://www.vegvesen.no/trafikk/ arba skambinkite 175.",
    source: "Šaltinis: Statens vegvesen, pagal Norvegijos viešųjų atvirųjų duomenų licenciją (NLOD): https://data.norge.no/nlod/en/2.0\nvegmcp nėra susijęs su Statens vegvesen.",
  },
};

const title = (p: MailPass) => `${p.name} (${p.road})`;
const pageUrl = (p: MailPass, lang: AlertLang) => `${SITE}${PASS_PATH[lang]}${p.slug}`;
const body = (parts: string[]) => `${parts.join("\n\n")}\n`;

export function confirmMail(lang: AlertLang, pass: MailPass, token: string, until: Date): { subject: string; text: string } {
  const w = WORDS[lang];
  const link = (act: "confirm" | "stop") => `${SITE}/varsel/?do=${act}&t=${token}&lang=${lang}`;
  return { subject: w.confirmSubject(title(pass)), text: body([...w.confirm(title(pass), alertTime(until, lang), link("confirm"), link("stop")), w.check, w.source]) };
}

export function openMail(lang: AlertLang, pass: MailPass, read: NonNullable<StatusRead>): { subject: string; text: string } {
  const w = WORDS[lang];
  return {
    subject: w.openSubject(title(pass)),
    text: body([`${w.open(title(pass))} ${w.status(word(lang, read.state), alertTime(read.readAt, lang))}`, w.late, w.check, w.page(pageUrl(pass, lang)), w.openEnd, w.source]),
  };
}

export function endedMail(lang: AlertLang, pass: MailPass, read: StatusRead): { subject: string; text: string } {
  const w = WORDS[lang];
  return {
    subject: w.endedSubject(title(pass)),
    text: body([`${w.ended(title(pass))} ${read ? w.status(word(lang, read.state), alertTime(read.readAt, lang)) : w.noStatus}`, w.check, w.page(pageUrl(pass, lang)), w.endedEnd, w.source]),
  };
}
