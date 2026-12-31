// The mountain pass hub on the pass list page (components/PassHub.astro): the count at the top,
// the risk on each row and the "is it open now?" answers, in Norwegian, English, Polish and
// Lithuanian. Polish and Lithuanian are translated from Norwegian with AI, like the rest of those
// pages, and use "label: number" lines so no plural forms need guessing.
import { LOCALE, type Lang } from "./langs";
import type { HubGroup, Risk } from "../lib/hub";

type Counts = Record<HubGroup, number>;
const num = (n: number, lang: Lang) => n.toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 });
/** NOBIL writes municipalities in capitals (ULLENSVANG); the answers write them as names. */
export const placeName = (p: string) => p.toLocaleLowerCase("nb").replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("nb"));
const total = (c: Counts) => c.open + c.warning + c.restricted + c.closed + c.unknown;

export interface HubCopy {
  /** The line at the top: how many passes are open, at what time. */
  count: (c: Counts, time: string) => string;
  /** Added to the count line when the live read failed and the statuses are the history log's last ones. */
  fromLog: string;
  /** The small line under a pass on the list, when the risk is worth showing. */
  riskRow: (r: Risk) => string;
  faqH: string;
  faqLead: string;
  question: (name: string) => string;
  /** The answer's first sentence, from the pass's status now. */
  answer: (state: string, name: string, road: string) => string;
  riskLine: (r: Risk) => string;
  charger: (name: string, place: string, km: number, maxKw: number) => string;
  noCharger: (km: number) => string;
  checked: (time: string) => string;
  more: (name: string) => string;
  source: string;
  guide: string;
}

/** The count line's extra parts as sentences of their own, each starting with a capital letter. */
const sentences = (parts: unknown[]) =>
  parts.length ? ` ${parts.map((p) => String(p).replace(/^./, (x) => x.toUpperCase())).join(". ")}.` : "";

const pct = (r: Risk) => ({ c: r.closure ?? 0, v: r.convoy ?? 0 });

export const hubCopy: Record<Lang, HubCopy> = {
  nb: {
    count: (c, time) => {
      const parts = [
        c.warning && `${c.warning} av dem har et varsel fra Statens vegvesen`,
        c.restricted && `${c.restricted} har kolonnekjøring eller stenges i perioder`,
        c.closed && `${c.closed} er stengt eller vinterstengt`,
        c.unknown && `for ${c.unknown} vet vi ikke status akkurat nå`,
      ].filter(Boolean);
      const open = c.open + c.warning;
      const all = total(c);
      const head = all === 1 ? `er den ene fjellovergangen vi følger ${open ? "åpen" : "ikke åpen"}` : `er ${open} av ${all} fjelloverganger vi følger ${open === 1 ? "åpen" : "åpne"}`;
      return `Kl. ${time} ${head}.${sentences(parts)}`;
    },
    fromLog: "Vi fikk ikke hentet status fra Statens vegvesen akkurat nå, så dette er den siste statusen loggen vår så.",
    riskRow: (r) => {
      const { c, v } = pct(r);
      return [c >= 10 && `${c} % fare for stenging`, v >= 10 && `${v} % fare for kolonne`].filter(Boolean).join(" og ") + ` de neste ${r.hours} timene`;
    },
    faqH: "Er fjellovergangene åpne nå?",
    faqLead: "Korte svar for de fjellovergangene flest spør om. Hvert svar er bygget på siste status fra Statens vegvesen da siden ble laget.",
    question: (name) => `Er ${name} åpen nå?`,
    answer: (state, name, road) => {
      const n = `${road} ${name}`;
      switch (state) {
        case "open": return `Ja, ${n} er åpen.`;
        case "caution": return `Ja, ${n} er åpen, men Statens vegvesen har et varsel der.`;
        case "convoy": return `Ja, men bare med kolonnekjøring: på ${n} kjører du i kolonne etter brøytebilen.`;
        case "intermittent_closures": return `Delvis. ${n} stenges i perioder.`;
        case "closed": return `Nei, ${n} er stengt.`;
        case "winter_closed": return `Nei, ${n} er vinterstengt.`;
        default: return `Vi vet ikke akkurat nå om ${n} er åpen. Sjekk vegvesen.no før du kjører.`;
      }
    },
    riskLine: (r) => `Statens vegvesen anslår ${pct(r).c} % sjanse for stenging og ${pct(r).v} % for kolonnekjøring de neste ${r.hours} timene.`,
    charger: (name, place, km, maxKw) => `Nærmeste hurtiglader vi finner er ${name}${place ? ` i ${place}` : ""}, opptil ${maxKw} kW og ${num(km, "nb")} km unna i luftlinje.`,
    noCharger: (km) => `NOBIL viser ingen offentlige hurtigladere innen ${km} km fra fjellovergangen.`,
    checked: (time) => `Sjekket kl. ${time}.`,
    more: (name) => `Mer om ${name}`,
    source: "Status og risiko: Statens vegvesen (DATEX II), NLOD. Ladere: NOBIL fra Enova, CC BY 4.0. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører.",
    guide: "Skal du over fjellet for første gang om vinteren? Les [guiden til vinterkjøring](/vinterkjoring/).",
  },
  en: {
    count: (c, time) => {
      const parts = [
        c.warning && `${c.warning} of them ${c.warning === 1 ? "has" : "have"} a warning from Statens vegvesen`,
        c.restricted && `${c.restricted} ${c.restricted === 1 ? "has convoy driving or closes" : "have convoy driving or close"} at times`,
        c.closed && `${c.closed} ${c.closed === 1 ? "is" : "are"} closed or closed for winter`,
        c.unknown && `for ${c.unknown} we don't know the status right now`,
      ].filter(Boolean);
      const open = c.open + c.warning;
      const all = total(c);
      const head = all === 1 ? `the one mountain pass we follow ${open ? "is" : "isn't"} open` : `${open} of the ${all} mountain passes we follow ${open === 1 ? "is" : "are"} open`;
      return `At ${time} Norway time, ${head}.${sentences(parts)}`;
    },
    fromLog: "We couldn't get the status from Statens vegvesen just now, so this is the last status our log saw.",
    riskRow: (r) => {
      const { c, v } = pct(r);
      return [c >= 10 && `${c}% risk of closure`, v >= 10 && `${v}% risk of convoy driving`].filter(Boolean).join(" and ") + ` in the next ${r.hours} hours`;
    },
    faqH: "Are the mountain passes open now?",
    faqLead: "Short answers for the passes people ask about most. Each answer is built from Statens vegvesen's latest status when this page was made.",
    question: (name) => `Is ${name} open now?`,
    answer: (state, name, road) => {
      const n = `${road} ${name}`;
      switch (state) {
        case "open": return `Yes, ${n} is open.`;
        case "caution": return `Yes, ${n} is open, but Statens vegvesen has a warning out there.`;
        case "convoy": return `Yes, but only in convoy: on ${n} you drive in a line behind the snowplough.`;
        case "intermittent_closures": return `Partly. ${n} closes at times.`;
        case "closed": return `No, ${n} is closed.`;
        case "winter_closed": return `No, ${n} is closed for winter.`;
        default: return `We don't know right now whether ${n} is open. Check vegvesen.no before you drive.`;
      }
    },
    riskLine: (r) => `Statens vegvesen puts the chance of a closure at ${pct(r).c}% and of convoy driving at ${pct(r).v}% over the next ${r.hours} hours.`,
    charger: (name, place, km, maxKw) => `The nearest fast charger we find is ${name}${place ? ` in ${place}` : ""}, up to ${maxKw} kW and ${num(km, "en")} km away in a straight line.`,
    noCharger: (km) => `NOBIL shows no public fast chargers within ${km} km of the pass.`,
    checked: (time) => `Checked at ${time} Norway time.`,
    more: (name) => `More about ${name}`,
    source: "Status and risk: Statens vegvesen (DATEX II), NLOD. Chargers: NOBIL by Enova, CC BY 4.0. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you drive.",
    guide: "Crossing the mountains in winter for the first time? Read the [winter driving guide](/en/winter-driving/).",
  },
  pl: {
    count: (c, time) =>
      [`Stan o ${time} (czas norweski). Otwarte przełęcze: ${c.open + c.warning} z ${total(c)}.`, c.warning && `Z ostrzeżeniem Statens vegvesen: ${c.warning}.`, c.restricted && `Konwój lub okresowe zamknięcia: ${c.restricted}.`, c.closed && `Zamknięte, także na zimę: ${c.closed}.`, c.unknown && `Stan nieznany: ${c.unknown}.`].filter(Boolean).join(" "),
    fromLog: "Nie udało się teraz pobrać stanu od Statens vegvesen, więc to ostatni stan zapisany w naszym dzienniku.",
    riskRow: (r) => {
      const { c, v } = pct(r);
      return [c >= 10 && `ryzyko zamknięcia ${c}%`, v >= 10 && `ryzyko konwoju ${v}%`].filter(Boolean).join(", ") + `, następne ${r.hours} h`;
    },
    faqH: "Czy przełęcze są teraz otwarte?",
    faqLead: "Krótkie odpowiedzi dla przełęczy, o które ludzie pytają najczęściej. Każda opiera się na ostatnim stanie od Statens vegvesen w chwili tworzenia strony.",
    question: (name) => `Czy ${name} jest teraz otwarta?`,
    answer: (state, name, road) => {
      const n = `${road} ${name}`;
      switch (state) {
        case "open": return `Tak, ${n} jest otwarta.`;
        case "caution": return `Tak, ${n} jest otwarta, ale Statens vegvesen wydał tam ostrzeżenie.`;
        case "convoy": return `Tak, ale tylko w konwoju: na ${n} jedzie się w kolumnie za pługiem.`;
        case "intermittent_closures": return `Częściowo. ${n} bywa okresowo zamykana.`;
        case "closed": return `Nie, ${n} jest zamknięta.`;
        case "winter_closed": return `Nie, ${n} jest zamknięta na zimę.`;
        default: return `Nie wiemy teraz, czy ${n} jest otwarta. Sprawdź vegvesen.no przed wyjazdem.`;
      }
    },
    riskLine: (r) => `Statens vegvesen szacuje ryzyko zamknięcia na ${pct(r).c}%, a jazdy w konwoju na ${pct(r).v}% w ciągu następnych ${r.hours} godzin.`,
    charger: (name, place, km, maxKw) => `Najbliższa szybka ładowarka, jaką znajdujemy: ${name}${place ? ` (${place})` : ""}, do ${maxKw} kW, ${num(km, "pl")} km w linii prostej.`,
    noCharger: (km) => `NOBIL nie pokazuje publicznych szybkich ładowarek w promieniu ${km} km od przełęczy.`,
    checked: (time) => `Sprawdzono o ${time} czasu norweskiego.`,
    more: (name) => `Więcej o: ${name}`,
    source: "Stan i ryzyko: Statens vegvesen (DATEX II), NLOD. Ładowarki: NOBIL od Enova, CC BY 4.0. Przed wyjazdem sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175.",
    guide: "Pierwszy raz zimą przez góry? Przeczytaj [poradnik jazdy zimą](/pl/jazda-zima/).",
  },
  lt: {
    count: (c, time) =>
      [`Būklė ${time} Norvegijos laiku. Atviros perėjos: ${c.open + c.warning} iš ${total(c)}.`, c.warning && `Su Statens vegvesen įspėjimu: ${c.warning}.`, c.restricted && `Važiavimas kolona arba kartais uždaroma: ${c.restricted}.`, c.closed && `Uždarytos, taip pat žiemai: ${c.closed}.`, c.unknown && `Būklė nežinoma: ${c.unknown}.`].filter(Boolean).join(" "),
    fromLog: "Šiuo metu nepavyko gauti būklės iš Statens vegvesen, todėl tai paskutinė mūsų žurnale užfiksuota būklė.",
    riskRow: (r) => {
      const { c, v } = pct(r);
      return [c >= 10 && `uždarymo rizika ${c} %`, v >= 10 && `kolonos rizika ${v} %`].filter(Boolean).join(", ") + `, kitos ${r.hours} val.`;
    },
    faqH: "Ar kalnų perėjos dabar atviros?",
    faqLead: "Trumpi atsakymai apie perėjas, apie kurias klausiama dažniausiai. Kiekvienas pagrįstas paskutine Statens vegvesen būkle, kai puslapis buvo sukurtas.",
    question: (name) => `Ar ${name} dabar atvira?`,
    answer: (state, name, road) => {
      const n = `${road} ${name}`;
      switch (state) {
        case "open": return `Taip, ${n} atvira.`;
        case "caution": return `Taip, ${n} atvira, bet Statens vegvesen ten paskelbė įspėjimą.`;
        case "convoy": return `Taip, bet tik kolona: ${n} važiuojama paskui sniego valytuvą.`;
        case "intermittent_closures": return `Iš dalies. ${n} kartais uždaroma.`;
        case "closed": return `Ne, ${n} uždaryta.`;
        case "winter_closed": return `Ne, ${n} uždaryta žiemai.`;
        default: return `Dabar nežinome, ar ${n} atvira. Prieš važiuodami patikrinkite vegvesen.no.`;
      }
    },
    riskLine: (r) => `Statens vegvesen vertina uždarymo tikimybę ${pct(r).c} %, o važiavimo kolona ${pct(r).v} % per kitas ${r.hours} val.`,
    charger: (name, place, km, maxKw) => `Artimiausias greitasis įkroviklis, kurį randame: ${name}${place ? ` (${place})` : ""}, iki ${maxKw} kW, ${num(km, "lt")} km tiesia linija.`,
    noCharger: (km) => `NOBIL nerodo viešų greitųjų įkroviklių ${km} km spinduliu nuo perėjos.`,
    checked: (time) => `Patikrinta ${time} Norvegijos laiku.`,
    more: (name) => `Daugiau apie: ${name}`,
    source: "Būklė ir rizika: Statens vegvesen (DATEX II), NLOD. Įkrovikliai: NOBIL iš Enova, CC BY 4.0. Prieš važiuodami patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175.",
    guide: "Pirmą kartą žiemą per kalnus? Perskaitykite [žiemos vairavimo gidą](/lt/vairavimas-ziema/).",
  },
};

/** The whole answer to "is it open now?", as one paragraph. */
export function hubAnswer(lang: Lang, f: { state: string; name: string; road: string; risk: Risk | null; shown: boolean; nearest: { name: string; place: string; km: number; maxKw: number } | null; searched: boolean; radiusKm: number; time: string }): string {
  const h = hubCopy[lang];
  return [
    h.answer(f.state, f.name, f.road),
    f.shown && f.risk ? h.riskLine(f.risk) : "",
    f.nearest ? h.charger(f.nearest.name, placeName(f.nearest.place), f.nearest.km, f.nearest.maxKw) : f.searched ? h.noCharger(f.radiusKm) : "",
    h.checked(f.time),
  ].filter(Boolean).join(" ");
}
