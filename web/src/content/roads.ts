import type { Kind } from "../lib/roads";
import type { Weather } from "../lib/weather";

// MET's symbol codes in plain words: what falls (or doesn't), and how hard.
const skyWords = {
  nb: { clear: "klart", fair: "lettskyet", partlycloudy: "delvis skyet", cloudy: "skyet", fog: "tåke", rain: "regn", sleet: "sludd", snow: "snø" },
  en: { clear: "clear", fair: "mostly clear", partlycloudy: "partly cloudy", cloudy: "cloudy", fog: "fog", rain: "rain", sleet: "sleet", snow: "snow" },
};
function skyText(lang: "nb" | "en", w: Weather): string {
  const words = skyWords[lang];
  const base = w.symbol.replace(/_(day|night|polartwilight)$/, "");
  const what = base === "fair" || base === "partlycloudy" ? words[base] : base === "clearsky" ? words.clear : words[w.sky];
  const showers = base.includes("showers");
  const strength = base.startsWith("light") ? (lang === "nb" ? "lett " : "light ") : base.startsWith("heavy") ? (lang === "nb" ? "kraftig " : "heavy ") : "";
  const kind = showers ? (lang === "nb" ? `${what}byger` : `${what} showers`) : what;
  const thunder = w.thunder ? (lang === "nb" ? " og torden" : " and thunder") : "";
  return `${strength}${kind}${thunder}`;
}
const num = (n: number, lang: "nb" | "en") => n.toLocaleString(lang === "nb" ? "nb-NO" : "en-GB", { maximumFractionDigits: 0 }).replace("-", "−");
function weatherLine(lang: "nb" | "en", name: string, w: Weather): string {
  const parts = [skyText(lang, w)];
  if (w.tempC != null) parts.push(`${num(w.tempC, lang)} °C`);
  if (w.windMs != null) parts.push(lang === "nb" ? `vind ${num(w.windMs, lang)} m/s` : `wind ${num(w.windMs, lang)} m/s`);
  const list = parts.join(", ");
  return lang === "nb"
    ? `Været ved ${name} neste time: ${list}.`
    : `Weather at ${name} for the next hour: ${list}.`;
}

export const roadCopy = {
  nb: {
    kindName: { pass: "fjellovergang", tunnel: "tunnel" } as Record<Kind, string>,
    listTitle: { pass: "Fjelloverganger: status og historikk", tunnel: "Tunneler: status og historikk" } as Record<Kind, string>,
    listLead: {
      pass: "Hver fjellovergang vi følger, med siste status og meldingene fra Statens vegvesen over tid.",
      tunnel: "Hver tunnel vi følger, med siste status og meldingene fra Statens vegvesen over tid.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): er det åpent? Status og historikk`,
    description: (name: string, road: string) => `Status for ${name} på ${road} nå, og meldingene fra Statens vegvesen over tid. Oppdatert hvert 15. minutt.`,
    now: "Nå",
    since: "Siden",
    sinceUnknown: "Vi begynte å følge med",
    checked: "Sist sjekket",
    latest: "Siste melding fra Statens vegvesen",
    historyH: "Historikk",
    historyLead: "Hver endring vi har sett. Tidene er når vi så endringen, opptil 15 minutter etter at den skjedde.",
    noHistory: "Ingen endringer ennå. Historikken startet 11. desember 2026.",
    events: { first_seen: "Første registrering", messages_changed: "Ny melding", gone: "Ikke lenger på listen" },
    askH: "Spør assistenten din",
    ask: (name: string) => `Legg til vegmcp i AI-assistenten din, og spør om ${name} før du kjører.`,
    askCta: "Slik legger du den til",
    credit: "Inneholder data under NLOD tilgjengeliggjort av Statens vegvesen. Historikken er satt sammen av vegmcp.",
    back: "Alle fjelloverganger",
    backTunnel: "Alle tunneler",
    home: "Til forsiden",
    empty: "Historikken er ikke i gang ennå. Prøv igjen om litt.",
    boardMore: "Historikk for alle fjelloverganger",
    boardTunnels: "og alle tunneler",
    weather: (name: string, w: Weather) => weatherLine("nb", name, w),
    weatherCredit: "Været i bildet er varselet for neste time fra",
  },
  en: {
    kindName: { pass: "mountain pass", tunnel: "tunnel" } as Record<Kind, string>,
    listTitle: { pass: "Mountain passes: status and history", tunnel: "Tunnels: status and history" } as Record<Kind, string>,
    listLead: {
      pass: "Every mountain pass we follow, with its latest status and Statens vegvesen's messages over time.",
      tunnel: "Every tunnel we follow, with its latest status and Statens vegvesen's messages over time.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): is it open? Status and history`,
    description: (name: string, road: string) => `Status for ${name} on ${road} now, and Statens vegvesen's messages over time. Updated every 15 minutes.`,
    now: "Now",
    since: "Since",
    sinceUnknown: "We started following it",
    checked: "Last checked",
    latest: "Latest message from Statens vegvesen, as published in Norwegian",
    historyH: "History",
    historyLead: "Every change we've seen. Times are when we saw the change, up to 15 minutes after it happened.",
    noHistory: "No changes yet. The history started on 11 December 2026.",
    events: { first_seen: "First seen", messages_changed: "New message", gone: "No longer listed" },
    askH: "Ask your assistant",
    ask: (name: string) => `Add vegmcp to your AI assistant and ask about ${name} before you drive.`,
    askCta: "How to add it",
    credit: "Contains data under NLOD made available by Statens vegvesen (the Norwegian Public Roads Administration). The history is compiled by vegmcp.",
    back: "All mountain passes",
    backTunnel: "All tunnels",
    home: "Front page",
    empty: "The history hasn't started yet. Try again shortly.",
    boardMore: "History for every mountain pass",
    boardTunnels: "and every tunnel",
    weather: (name: string, w: Weather) => weatherLine("en", name, w),
    weatherCredit: "The weather in the picture is the next-hour forecast from",
  },
};
