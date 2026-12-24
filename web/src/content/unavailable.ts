// The 503 page's words (pages/503.astro), in every language of the site. Shown when the
// history log can't be read, so a pass or tunnel page can't be built. The pl and lt text is
// AI-translated, like the rest of those pages.
import type { Lang } from "./langs";

export type UnavailableCopy = { title: string; h1: string; lead: string; still: string; home: string };

export const unavailable: Record<Lang, UnavailableCopy> = {
  nb: {
    title: "Midlertidig utilgjengelig",
    h1: "Midlertidig stengt",
    lead: "Vi får ikke lest statusloggen vår akkurat nå, så denne siden kan ikke vises. Prøv igjen om et par minutter.",
    still: "Forsiden og assistenten din viser fortsatt status fra Statens vegvesen.",
    home: "Til forsiden",
  },
  en: {
    title: "Temporarily unavailable",
    h1: "Temporarily closed",
    lead: "We can't read our status log right now, so this page can't be shown. Try again in a few minutes.",
    still: "The front page and your assistant still show the status from Statens vegvesen.",
    home: "Go to the front page",
  },
  pl: {
    title: "Chwilowo niedostępne",
    h1: "Chwilowo zamknięte",
    lead: "Nie możemy teraz odczytać naszego dziennika stanu, więc tej strony nie da się wyświetlić. Spróbuj ponownie za kilka minut.",
    still: "Strona główna i Twój asystent nadal pokazują stan od Statens vegvesen.",
    home: "Strona główna",
  },
  lt: {
    title: "Laikinai nepasiekiama",
    h1: "Laikinai uždaryta",
    lead: "Šiuo metu negalime nuskaityti savo būsenos žurnalo, todėl šio puslapio parodyti negalime. Bandykite dar kartą po kelių minučių.",
    still: "Pradžios puslapis ir jūsų asistentas vis dar rodo Statens vegvesen pateikiamą būseną.",
    home: "Į pradžios puslapį",
  },
};
