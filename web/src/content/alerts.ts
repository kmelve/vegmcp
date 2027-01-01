// The words of "one message when it opens": the form on pass pages (components/OpensAlert.astro) and
// the result pages at /varsel/. The emails themselves are in agent/lib/alert-mails.ts. The feature is
// off until its settings are in place, so nothing here shows on vegmcp.no yet (docs/opening-alerts.md).
import type { Lang } from "./langs";

/** What /varsel/ can say. */
export type AlertView =
  | "sent" | "invalid" | "limit" | "no-pass" | "not-closed" | "failed" | "cross-site"
  | "ask-confirm" | "ask-stop" | "confirmed" | "stopped" | "gone" | "unavailable";

export interface AlertCopy {
  h: string;
  /** What the visitor gets, by the state the pass is in now. */
  lead: (name: string, state: string) => string;
  /** What happens to the address, and when it's deleted. */
  how: string;
  email: string;
  hours: string;
  hour: (h: number) => string;
  button: string;
  privacy: string;
  source: string;
  views: Record<AlertView, { h: string; p: string }>;
  until: (pass: string, time: string) => string;
  confirmButton: string;
  stopButton: string;
  toPass: string;
  toPasses: string;
  check: string;
}

export const alertsCopy: Record<Lang, AlertCopy> = {
  nb: {
    h: "Få beskjed når den åpner",
    lead: (name, state) =>
      state === "convoy" ? `Vi sender deg én e-post når ${name} er åpen uten kolonnekjøring.`
      : state === "intermittent_closures" ? `Vi sender deg én e-post når ${name} ikke lenger er periodevis stengt.`
      : `Vi sender deg én e-post når ${name} åpner.`,
    how: "Først får du en e-post der du bekrefter. Vi leser statusen hvert 15. minutt, så beskjeden kan komme opptil et kvarter etter åpningen. Adressen din slettes når beskjeden er sendt eller tiden er ute, og etter omtrent en time hvis du ikke bekrefter.",
    email: "E-post",
    hours: "Vent i",
    hour: (h) => `${h} timer`,
    button: "Gi meg beskjed",
    privacy: "Personvern",
    source: "Status fra Statens vegvesen (NLOD).",
    views: {
      sent: { h: "Sjekk e-posten din", p: "Er adressen riktig, har vi sendt en lenke der du bekrefter. Varselet starter først da, og lenken virker i en time. Har adressen alt et varsel for fjellovergangen, eller så mange varsler som den kan ha, kommer det ingen ny e-post." },
      invalid: { h: "Adressen ser ikke riktig ut", p: "Vi har ikke lagret eller sendt noe. Gå tilbake og sjekk e-postadressen." },
      limit: { h: "For mange forsøk i dag", p: "Det har kommet for mange forespørsler fra nettet ditt i dag. Vi har ikke lagret eller sendt noe. Prøv igjen i morgen." },
      "no-pass": { h: "Vi fant ikke fjellovergangen", p: "Vi har ikke lagret eller sendt noe. Finn fjellovergangen i listen og prøv igjen derfra." },
      "not-closed": { h: "Ikke noe å vente på nå", p: "Da vi sjekket, var det verken stengt eller kolonnekjøring på fjellovergangen, eller så er den vinterstengt. Vi har ikke lagret eller sendt noe. Se statusen på siden til fjellovergangen." },
      failed: { h: "Vi fikk ikke sendt e-posten", p: "Varselet er ikke satt opp, og adressen din er ikke lagret. Prøv igjen om litt." },
      "cross-site": { h: "Vi kunne ikke ta imot skjemaet", p: "Nettleseren din sa ikke at skjemaet kom fra vegmcp.no. Vi har ikke lagret eller sendt noe. Åpne siden til fjellovergangen og prøv igjen derfra." },
      "ask-confirm": { h: "Start varselet?", p: "Trykk på knappen, så sender vi deg én e-post når fjellovergangen åpner." },
      "ask-stop": { h: "Stoppe varselet?", p: "Trykk på knappen, så stopper vi varselet og sletter adressen din." },
      confirmed: { h: "Varselet er på", p: "Du får én e-post når fjellovergangen åpner, eller når tiden er ute. Deretter sletter vi adressen din." },
      stopped: { h: "Varselet er stoppet", p: "Adressen din er slettet, og vi sender ikke mer." },
      gone: { h: "Varselet finnes ikke lenger", p: "Det er sendt, stoppet eller gått ut, eller lenken er mer enn en time gammel og ble aldri bekreftet. Du kan be om et nytt på siden til fjellovergangen." },
      unavailable: { h: "Vi fikk ikke gjort det akkurat nå", p: "Vi når ikke lageret vårt. Ingenting er endret så vidt vi vet. Prøv igjen om litt." },
    },
    until: (pass, time) => `${pass}. Varselet varer til ${time}.`,
    confirmButton: "Start varselet",
    stopButton: "Stopp varselet og slett adressen",
    toPass: "Til fjellovergangen",
    toPasses: "Alle fjelloverganger",
    check: "Sjekk alltid [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører. Status kommer fra Statens vegvesen (NLOD).",
  },
  en: {
    h: "Get a message when it opens",
    lead: (name, state) =>
      state === "convoy" ? `We send you one email when ${name} is open without convoy driving.`
      : state === "intermittent_closures" ? `We send you one email when ${name} is no longer closed at times.`
      : `We send you one email when ${name} opens.`,
    how: "First you get an email to confirm. We read the status every 15 minutes, so the message can come up to a quarter of an hour after the opening. Your address is deleted once the message is sent or the time is up, and after about an hour if you don't confirm.",
    email: "Email",
    hours: "Wait for",
    hour: (h) => `${h} hours`,
    button: "Tell me",
    privacy: "Privacy",
    source: "Status from Statens vegvesen (NLOD).",
    views: {
      sent: { h: "Check your email", p: "If the address is right, we have sent a link to confirm. The alert starts only then, and the link works for an hour. If the address already has an alert for this pass, or as many alerts as it can have, no new email comes." },
      invalid: { h: "That address doesn't look right", p: "We haven't stored or sent anything. Go back and check the email address." },
      limit: { h: "Too many tries today", p: "Too many requests have come from your network today. We haven't stored or sent anything. Try again tomorrow." },
      "no-pass": { h: "We couldn't find the pass", p: "We haven't stored or sent anything. Find the pass in the list and try again from there." },
      "not-closed": { h: "Nothing to wait for now", p: "When we checked, the pass was neither closed nor in convoy driving, or it is closed for the winter. We haven't stored or sent anything. See the status on the pass page." },
      failed: { h: "We couldn't send the email", p: "The alert isn't set up and your address isn't stored. Try again in a little while." },
      "cross-site": { h: "We couldn't accept the form", p: "Your browser didn't say that the form came from vegmcp.no. We haven't stored or sent anything. Open the pass page and try again from there." },
      "ask-confirm": { h: "Start the alert?", p: "Press the button and we send you one email when the pass opens." },
      "ask-stop": { h: "Stop the alert?", p: "Press the button and we stop the alert and delete your address." },
      confirmed: { h: "The alert is on", p: "You get one email when the pass opens, or when the time is up. Then we delete your address." },
      stopped: { h: "The alert is stopped", p: "Your address is deleted and we send nothing more." },
      gone: { h: "This alert is over", p: "It was sent, stopped or ran out, or the link is more than an hour old and was never confirmed. You can ask for a new one on the pass page." },
      unavailable: { h: "We couldn't do that just now", p: "We can't reach our storage. As far as we know nothing has changed. Try again in a little while." },
    },
    until: (pass, time) => `${pass}. The alert lasts until ${time} Norwegian time.`,
    confirmButton: "Start the alert",
    stopButton: "Stop the alert and delete my address",
    toPass: "To the pass",
    toPasses: "All mountain passes",
    check: "Always check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you drive. Status comes from Statens vegvesen (NLOD).",
  },
  pl: {
    h: "Wiadomość, gdy przełęcz się otworzy",
    lead: (name, state) =>
      state === "convoy" ? `Wyślemy ci jeden e-mail, gdy przełęcz ${name} będzie otwarta bez jazdy w konwoju.`
      : state === "intermittent_closures" ? `Wyślemy ci jeden e-mail, gdy przełęcz ${name} nie będzie już okresowo zamykana.`
      : `Wyślemy ci jeden e-mail, gdy przełęcz ${name} zostanie otwarta.`,
    how: "Najpierw dostaniesz e-mail z prośbą o potwierdzenie. Stan odczytujemy co 15 minut, więc wiadomość może przyjść do kwadransa po otwarciu. Twój adres usuwamy po wysłaniu wiadomości lub po upływie czasu, a bez potwierdzenia po około godzinie.",
    email: "E-mail",
    hours: "Czekaj",
    hour: (h) => (h === 24 || h === 72 ? `${h} godziny` : `${h} godz.`),
    button: "Powiadom mnie",
    privacy: "Prywatność",
    source: "Stan dróg: Statens vegvesen (NLOD).",
    views: {
      sent: { h: "Sprawdź pocztę", p: "Jeśli adres jest poprawny, wysłaliśmy link do potwierdzenia. Powiadomienie włącza się dopiero wtedy, a link działa przez godzinę. Jeśli adres ma już powiadomienie dla tej przełęczy albo maksymalną liczbę powiadomień, nowy e-mail nie przyjdzie." },
      invalid: { h: "Adres wygląda na niepoprawny", p: "Niczego nie zapisaliśmy ani nie wysłaliśmy. Wróć i sprawdź adres e-mail." },
      limit: { h: "Za dużo prób dzisiaj", p: "Z twojej sieci przyszło dziś zbyt wiele próśb. Niczego nie zapisaliśmy ani nie wysłaliśmy. Spróbuj jutro." },
      "no-pass": { h: "Nie znaleźliśmy tej przełęczy", p: "Niczego nie zapisaliśmy ani nie wysłaliśmy. Znajdź przełęcz na liście i spróbuj stamtąd." },
      "not-closed": { h: "Teraz nie ma na co czekać", p: "Gdy sprawdzaliśmy, przełęcz nie była zamknięta ani przejezdna tylko w konwoju, albo jest zamknięta na zimę. Niczego nie zapisaliśmy ani nie wysłaliśmy. Zobacz stan na stronie przełęczy." },
      failed: { h: "Nie udało się wysłać e-maila", p: "Powiadomienie nie jest ustawione, a twój adres nie został zapisany. Spróbuj za chwilę." },
      "cross-site": { h: "Nie mogliśmy przyjąć formularza", p: "Przeglądarka nie potwierdziła, że formularz pochodzi z vegmcp.no. Niczego nie zapisaliśmy ani nie wysłaliśmy. Otwórz stronę przełęczy i spróbuj stamtąd." },
      "ask-confirm": { h: "Włączyć powiadomienie?", p: "Naciśnij przycisk, a wyślemy ci jeden e-mail, gdy przełęcz zostanie otwarta." },
      "ask-stop": { h: "Wyłączyć powiadomienie?", p: "Naciśnij przycisk, a wyłączymy powiadomienie i usuniemy twój adres." },
      confirmed: { h: "Powiadomienie jest włączone", p: "Dostaniesz jeden e-mail, gdy przełęcz zostanie otwarta lub gdy minie czas. Potem usuniemy twój adres." },
      stopped: { h: "Powiadomienie jest wyłączone", p: "Twój adres został usunięty i nie wyślemy nic więcej." },
      gone: { h: "Tego powiadomienia już nie ma", p: "Zostało wysłane, wyłączone lub wygasło, albo link ma ponad godzinę i nie został potwierdzony. O nowe możesz poprosić na stronie przełęczy." },
      unavailable: { h: "Teraz się nie udało", p: "Nie możemy połączyć się z naszą bazą danych. O ile wiemy, nic się nie zmieniło. Spróbuj za chwilę." },
    },
    until: (pass, time) => `${pass}. Powiadomienie jest aktywne do ${time} czasu norweskiego.`,
    confirmButton: "Włącz powiadomienie",
    stopButton: "Wyłącz i usuń mój adres",
    toPass: "Do strony przełęczy",
    toPasses: "Wszystkie przełęcze",
    check: "Przed wyjazdem zawsze sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175. Stan pochodzi od Statens vegvesen (NLOD).",
  },
  lt: {
    h: "Gaukite pranešimą, kai perėja atsidarys",
    lead: (name, state) =>
      state === "convoy" ? `Atsiųsime jums vieną el. laišką, kai perėja ${name} bus atvira be važiavimo kolona.`
      : state === "intermittent_closures" ? `Atsiųsime jums vieną el. laišką, kai perėja ${name} nebebus kartais uždaroma.`
      : `Atsiųsime jums vieną el. laišką, kai perėja ${name} bus atidaryta.`,
    how: "Pirmiausia gausite laišką su prašymu patvirtinti. Būklę nuskaitome kas 15 minučių, todėl pranešimas gali ateiti iki ketvirčio valandos po atidarymo. Jūsų adresą ištriname išsiuntę pranešimą arba pasibaigus laikui, o nepatvirtinus – maždaug po valandos.",
    email: "El. paštas",
    hours: "Laukti",
    hour: (h) => (h === 24 || h === 72 ? `${h} valandas` : `${h} val.`),
    button: "Pranešti man",
    privacy: "Privatumas",
    source: "Būklė: Statens vegvesen (NLOD).",
    views: {
      sent: { h: "Patikrinkite el. paštą", p: "Jei adresas teisingas, išsiuntėme patvirtinimo nuorodą. Pranešimas įjungiamas tik tada, o nuoroda veikia valandą. Jei adresas jau turi šios perėjos pranešimą arba didžiausią leidžiamą pranešimų skaičių, naujo laiško nebus." },
      invalid: { h: "Adresas atrodo neteisingas", p: "Nieko neišsaugojome ir neišsiuntėme. Grįžkite ir patikrinkite el. pašto adresą." },
      limit: { h: "Šiandien per daug bandymų", p: "Šiandien iš jūsų tinklo gavome per daug prašymų. Nieko neišsaugojome ir neišsiuntėme. Bandykite rytoj." },
      "no-pass": { h: "Neradome šios perėjos", p: "Nieko neišsaugojome ir neišsiuntėme. Raskite perėją sąraše ir bandykite iš ten." },
      "not-closed": { h: "Dabar nėra ko laukti", p: "Kai tikrinome, perėja nebuvo uždaryta ir per ją nebuvo važiuojama kolona, arba ji uždaryta žiemai. Nieko neišsaugojome ir neišsiuntėme. Būklę rasite perėjos puslapyje." },
      failed: { h: "Nepavyko išsiųsti laiško", p: "Pranešimas nenustatytas, o jūsų adresas neišsaugotas. Bandykite po kurio laiko." },
      "cross-site": { h: "Negalėjome priimti formos", p: "Naršyklė nepatvirtino, kad forma atėjo iš vegmcp.no. Nieko neišsaugojome ir neišsiuntėme. Atverkite perėjos puslapį ir bandykite iš ten." },
      "ask-confirm": { h: "Įjungti pranešimą?", p: "Paspauskite mygtuką ir atsiųsime jums vieną el. laišką, kai perėja bus atidaryta." },
      "ask-stop": { h: "Išjungti pranešimą?", p: "Paspauskite mygtuką ir išjungsime pranešimą bei ištrinsime jūsų adresą." },
      confirmed: { h: "Pranešimas įjungtas", p: "Gausite vieną el. laišką, kai perėja bus atidaryta arba kai baigsis laikas. Tada jūsų adresą ištrinsime." },
      stopped: { h: "Pranešimas išjungtas", p: "Jūsų adresas ištrintas ir daugiau nieko nesiųsime." },
      gone: { h: "Šio pranešimo nebėra", p: "Jis išsiųstas, išjungtas arba baigėsi, arba nuoroda senesnė nei valanda ir nebuvo patvirtinta. Naujo galite paprašyti perėjos puslapyje." },
      unavailable: { h: "Dabar nepavyko", p: "Negalime pasiekti savo duomenų bazės. Kiek žinome, niekas nepasikeitė. Bandykite po kurio laiko." },
    },
    until: (pass, time) => `${pass}. Pranešimas galioja iki ${time} Norvegijos laiku.`,
    confirmButton: "Įjungti pranešimą",
    stopButton: "Išjungti ir ištrinti mano adresą",
    toPass: "Į perėjos puslapį",
    toPasses: "Visos perėjos",
    check: "Prieš važiuodami visada pasitikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175. Būklės duomenys – Statens vegvesen (NLOD).",
  },
};
