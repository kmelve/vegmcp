// The closure odds section on pass pages (layouts/Road.astro, lib/odds.ts), in Norwegian, English,
// Polish and Lithuanian. Polish and Lithuanian are translated from Norwegian with AI, like the
// rest of those pages.
import { LOCALE, type Lang } from "./langs";
import { BANDS, openChance, pctOf, type Odds, type TimeShare, type TrackRow } from "../lib/odds";

const day = (iso: string, lang: Lang) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "Europe/Oslo", day: "numeric", month: "long" }).format(new Date(iso));
const days = (s: TimeShare) => Math.max(1, Math.round(s.hours / 24));
type R = NonNullable<Odds["risk"]>;

export interface OddsCopy {
  h: string;
  lead: string;
  soonH: (hours: number) => string;
  soon: (r: R, open: number | null) => string;
  noRisk: string;
  noRead: string;
  track: (row: TrackRow) => string;
  noTrack: string;
  laterH: string;
  share: (s: TimeShare, name: string) => string;
  noShare: string;
  source: string;
}

const band = (row: TrackRow) => BANDS[row.band];
/** Whole numbers with the language's thousands separator: 13 329 in Norwegian, 13,329 in English. */
export const count = (n: number, lang: Lang) => n.toLocaleString(LOCALE[lang], { maximumFractionDigits: 0 });

export const oddsCopy: Record<Lang, OddsCopy> = {
  nb: {
    h: "Sjansen for at den er åpen når du kommer",
    lead: "Grove tall: loggen vår begynte 11. desember 2026. De sier hva som har skjedd, ikke hva som kommer til å skje.",
    soonH: (h) => `De neste ${h} timene`,
    soon: (r, open) => `Statens vegvesen anslår ${r.closure ?? 0} % sjanse for stenging og ${r.convoy ?? 0} % for kolonnekjøring.${open == null ? "" : open >= 100 ? " Det er det laveste tallet de gir, men en stenging kan likevel komme på kort varsel." : ` Det gir ${open} % sjanse for at den ikke stenger.`}`,
    noRisk: "Statens vegvesen publiserer ikke stengningsrisiko for denne fjellovergangen.",
    noRead: "Vi fikk ikke hentet Statens vegvesens risiko for denne fjellovergangen akkurat nå. Last siden på nytt om litt.",
    track: (row) => `Når Statens vegvesen har gitt ${band(row)[0]}–${band(row)[1]} % sjanse for stenging, har en fjellovergang stengt innen 6 timer i ${pctOf(row.closed, row.hours)} % av ${count(row.hours, "nb")} timer vi har logget, talt for alle fjellovergangene vi følger.`,
    noTrack: "Vi har ikke logget nok timer med denne risikoen ennå til å si hvor godt tallet har truffet.",
    laterH: "Lenger frem",
    share: (s, name) => `Siden ${day(s.since, "nb")} (${days(s)} dager) har ${name} vært åpen ${s.open} % av tiden, hatt kolonnekjøring ${s.convoy} % og vært stengt ${s.closed} %.`,
    noShare: "Vi har logget denne fjellovergangen for kort til å si noe ennå.",
    source: "Kilde: Statens vegvesen (DATEX II), NLOD, og vegmcp sin egen logg av statusen. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører.",
  },
  en: {
    h: "The chance it's open when you get there",
    lead: "Rough numbers: our log began on 11 December 2026. They say what has happened, not what will happen.",
    soonH: (h) => `The next ${h} hours`,
    soon: (r, open) => `Statens vegvesen puts the chance of a closure at ${r.closure ?? 0}% and of convoy driving at ${r.convoy ?? 0}%.${open == null ? "" : open >= 100 ? " That's the lowest number they give, but a closure can still come at short notice." : ` That's a ${open}% chance it doesn't close.`}`,
    noRisk: "Statens vegvesen doesn't publish a closure risk for this pass.",
    noRead: "We couldn't get Statens vegvesen's risk for this pass just now. Reload the page in a little while.",
    track: (row) => `When Statens vegvesen gave a ${band(row)[0]}–${band(row)[1]}% chance of closure, a pass closed within 6 hours in ${pctOf(row.closed, row.hours)}% of ${count(row.hours, "en")} hours we logged, counted over every pass we follow.`,
    noTrack: "We haven't logged enough hours at this risk yet to say how well the number has held up.",
    laterH: "Further ahead",
    share: (s, name) => `Since ${day(s.since, "en")} (${days(s)} days), ${name} has been open ${s.open}% of the time, in convoy ${s.convoy}% and closed ${s.closed}%.`,
    noShare: "We've logged this pass for too short a time to say anything yet.",
    source: "Source: Statens vegvesen (DATEX II), NLOD, and vegmcp's own log of the status. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you drive.",
  },
  pl: {
    h: "Szansa, że będzie otwarta, gdy dojedziesz",
    lead: "Przybliżone liczby: nasz zapis zaczął się 11 grudnia 2026. Mówią, co się działo, a nie co się stanie.",
    soonH: (h) => `Następne godziny: ${h}`,
    soon: (r, open) => `Statens vegvesen szacuje szansę zamknięcia na ${r.closure ?? 0}%, a jazdy w konwoju na ${r.convoy ?? 0}%.${open == null ? "" : open >= 100 ? " To najniższa wartość, jaką podają, ale zamknięcie i tak może nastąpić bez wcześniejszego ostrzeżenia." : ` Szansa, że nie zostanie zamknięta: ${open}%.`}`,
    noRisk: "Statens vegvesen nie publikuje ryzyka zamknięcia dla tej przełęczy.",
    noRead: "Nie udało się teraz pobrać oceny ryzyka Statens vegvesen dla tej przełęczy. Odśwież stronę za chwilę.",
    track: (row) => `Gdy Statens vegvesen podawał ${band(row)[0]}–${band(row)[1]}% szansy na zamknięcie, przełęcz zamykano w ciągu 6 godzin w ${pctOf(row.closed, row.hours)}% zapisanych godzin (łącznie: ${count(row.hours, "pl")}), licząc wszystkie śledzone przełęcze.`,
    noTrack: "Nie zapisaliśmy jeszcze dość godzin z takim ryzykiem, by ocenić, jak trafna jest ta liczba.",
    laterH: "Dalej w przyszłość",
    share: (s, name) => `Od ${day(s.since, "pl")} (dni: ${days(s)}) ${name}: otwarta przez ${s.open}% czasu, konwój ${s.convoy}%, zamknięta ${s.closed}%.`,
    noShare: "Śledzimy tę przełęcz zbyt krótko, by coś powiedzieć.",
    source: "Źródło: Statens vegvesen (DATEX II), NLOD, oraz własny zapis stanu vegmcp. Przed wyjazdem sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175.",
  },
  lt: {
    h: "Tikimybė, kad bus atvira, kai atvyksite",
    lead: "Apytiksliai skaičiai: mūsų žurnalas pradėtas 2026 m. gruodžio 11 d. Jie rodo, kas vyko, o ne kas įvyks.",
    soonH: (h) => `Kitos ${h} val.`,
    soon: (r, open) => `Statens vegvesen vertina uždarymo tikimybę ${r.closure ?? 0} %, o važiavimo kolona ${r.convoy ?? 0} %.${open == null ? "" : open >= 100 ? " Tai mažiausias jų skelbiamas skaičius, bet perėja vis tiek gali būti uždaryta be ilgo įspėjimo." : ` Tikimybė, kad nebus uždaryta: ${open} %.`}`,
    noRisk: "Statens vegvesen šiai perėjai uždarymo rizikos neskelbia.",
    noRead: "Dabar nepavyko gauti Statens vegvesen rizikos vertinimo šiai perėjai. Po kurio laiko atnaujinkite puslapį.",
    track: (row) => `Kai Statens vegvesen nurodė ${band(row)[0]}–${band(row)[1]} % uždarymo tikimybę, perėja per 6 valandas buvo uždaryta ${pctOf(row.closed, row.hours)} % užregistruotų valandų (iš viso: ${count(row.hours, "lt")}), skaičiuojant visas stebimas perėjas.`,
    noTrack: "Dar neužregistravome pakankamai valandų su tokia rizika, kad galėtume įvertinti skaičiaus tikslumą.",
    laterH: "Toliau į ateitį",
    share: (s, name) => `Nuo ${day(s.since, "lt")} (dienų: ${days(s)}) ${name}: atvira ${s.open} % laiko, kolona ${s.convoy} %, uždaryta ${s.closed} %.`,
    noShare: "Šią perėją stebime per trumpai, kad ką nors pasakytume.",
    source: "Šaltinis: Statens vegvesen (DATEX II), NLOD, ir vegmcp būklės žurnalas. Prieš važiuodami patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175.",
  },
};

export { openChance };
