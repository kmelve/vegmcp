// The climb and bends section on pass pages (layouts/Road.astro), in Norwegian, English, Polish and Lithuanian.
import type { Side } from "../../../agent/lib/profile";
import type { ClimbGap } from "../lib/profile";

const nbNum = (n: number) => String(n).replace(".", ",");
const enNum = (n: number) => String(n);
// Polish and Lithuanian write a decimal comma too.
const plNum = nbNum;
const ltNum = nbNum;

export const passClimb = {
  nb: {
    h: "Stigning og svinger",
    lead: "Målt på vegens egen linje med høyder i NVDB, mellom endene av Statens vegvesens strekning for fjellovergangen.",
    side: { north: "nord", south: "sør", east: "øst", west: "vest" } as Record<Side, string>,
    from: (s: string) => `Fra ${s}`,
    profileLabel: (name: string) => `Høydeprofil for ${name}`,
    stretched: "Høyden er strukket for å synes. Den oransje biten er den bratteste halvkilometeren fra hver side.",
    top: (m: number) => `${m} moh.`,
    climb: (m: number, km: number) => (m < 20 ? "Nesten flatt til toppen." : `${m} m opp på ${nbNum(km)} km`),
    average: (pct: number) => `i snitt ${nbNum(pct)} %`,
    steepest: (pct: number, km: number) => `brattest ${nbNum(pct)} % over 500 m, ${nbNum(km)} km inn`,
    highest: "Høyeste punkt",
    lowest: "Laveste punkt",
    planLabel: (name: string) => `Vegen over ${name} sett ovenfra, med hårnålssvingene merket`,
    planCaption: (len: number, straight: number, ratio: number) =>
      `Vegen er ${nbNum(len)} km. I rett linje er det ${nbNum(straight)} km mellom endene, så vegen er ${nbNum(ratio)} ganger så lang.`,
    bends: (n: number, circles: number) =>
      `${n === 0 ? "Ingen hårnålssvinger" : n === 1 ? "1 hårnålssving" : `${n} hårnålssvinger`}, og alt i alt snur vegen ${nbNum(circles)} hele runder.`,
    straightBar: (km: number) => `Rett linje: ${nbNum(km)} km`,
    roadBar: (km: number) => `Vegen: ${nbNum(km)} km`,
    north: "N",
    gentler: (name: string, road: string, pct: number, pins: number) =>
      `Slakere for samme tur: ${name} (${road}), brattest ${nbNum(pct)} % over 500 m, ${pins === 1 ? "1 hårnålssving" : `${pins} hårnålssvinger`}.`,
    source:
      "Kilde: vegnettet i [NVDB](https://nvdb.no/), Statens vegvesens vegdatabase (NLOD). Se vegen i [Vegkart](https://vegkart.atlas.vegvesen.no/). Stigningen er snitt over 500 m, så korte bakker kan være brattere. En hårnålssving er en sving på 150 grader eller mer innenfor 160 m.",
    credit: "Stigning og svinger: NVDB, Statens vegvesen (NLOD).",
    gap: {
      "no-ends": "Vi kan ikke måle stigningen og svingene her ennå: dataene vi leser fra Statens vegvesen sier ikke hvor strekningen begynner og slutter.",
      "no-road-line": "NVDB, Statens vegvesens vegdatabase, hadde ingen sammenhengende veglinje mellom endene av strekningen sist vi prøvde, så stigningen og svingene mangler. Vi prøver igjen hver uke.",
      "not-measured": "Vi har ikke målt denne fjellovergangen ennå. Vi måler noen hvert kvarter, så se igjen senere.",
      "unavailable": "Vi fikk ikke hentet stigningen og svingene akkurat nå. Prøv igjen om litt.",
    } as Record<ClimbGap, string>,
  },
  en: {
    h: "Climb and bends",
    lead: "Measured on the road's own line with heights in NVDB, between the ends of Statens vegvesen's stretch for the pass.",
    side: { north: "north", south: "south", east: "east", west: "west" } as Record<Side, string>,
    from: (s: string) => `From the ${s}`,
    profileLabel: (name: string) => `Altitude profile of ${name}`,
    stretched: "Heights are stretched to show. The orange piece is the steepest half kilometre from each side.",
    top: (m: number) => `${m} m`,
    climb: (m: number, km: number) => (m < 20 ? "Nearly flat to the top." : `${m} m up over ${enNum(km)} km`),
    average: (pct: number) => `${enNum(pct)} % on average`,
    steepest: (pct: number, km: number) => `steepest ${enNum(pct)} % over 500 m, ${enNum(km)} km in`,
    highest: "Highest point",
    lowest: "Lowest point",
    planLabel: (name: string) => `The road over ${name} seen from above, with the hairpin bends marked`,
    planCaption: (len: number, straight: number, ratio: number) =>
      `The road is ${enNum(len)} km. In a straight line the ends are ${enNum(straight)} km apart, so the road is ${enNum(ratio)} times as long.`,
    bends: (n: number, circles: number) =>
      `${n === 0 ? "No hairpin bends" : n === 1 ? "1 hairpin bend" : `${n} hairpin bends`}, and in all the road turns through ${enNum(circles)} full circles.`,
    straightBar: (km: number) => `Straight line: ${enNum(km)} km`,
    roadBar: (km: number) => `The road: ${enNum(km)} km`,
    north: "N",
    gentler: (name: string, road: string, pct: number, pins: number) =>
      `Gentler for the same trip: ${name} (${road}), steepest ${enNum(pct)} % over 500 m, ${pins === 1 ? "1 hairpin bend" : `${pins} hairpin bends`}.`,
    source:
      "Source: the road network in [NVDB](https://nvdb.no/), Statens vegvesen's road database (NLOD). See the road in [Vegkart](https://vegkart.atlas.vegvesen.no/). Grades are averaged over 500 m, so short hills can be steeper. A hairpin is a bend of 150 degrees or more within 160 m.",
    credit: "Climb and bends: NVDB, Statens vegvesen (NLOD).",
    gap: {
      "no-ends": "We can't measure the climb and bends here yet: the data we read from Statens vegvesen doesn't say where the stretch starts and ends.",
      "no-road-line": "NVDB, Statens vegvesen's road database, had no connected road line between the ends of the stretch when we last tried, so the climb and bends are missing. We try again every week.",
      "not-measured": "We haven't measured this pass yet. We measure a few every 15 minutes, so check back later.",
      "unavailable": "We couldn't load the climb and bends just now. Try again in a little while.",
    } as Record<ClimbGap, string>,
  },
  pl: {
    h: "Podjazd i zakręty",
    lead: "Zmierzone na linii samej drogi z wysokościami z NVDB, między końcami odcinka, który Statens vegvesen wyznacza dla przełęczy.",
    side: { north: "północ", south: "południe", east: "wschód", west: "zachód" } as Record<Side, string>,
    from: (s: string) => `Od ${({ "północ": "północy", "południe": "południa", "wschód": "wschodu", "zachód": "zachodu" } as Record<string, string>)[s] ?? s}`,
    profileLabel: (name: string) => `Profil wysokości: ${name}`,
    stretched: "Wysokości są rozciągnięte, żeby było je widać. Pomarańczowy fragment to najbardziej stromy pół kilometra z każdej strony.",
    top: (m: number) => `${m} m n.p.m.`,
    climb: (m: number, km: number) => (m < 20 ? "Prawie płasko aż na szczyt." : `${m} m w górę na ${plNum(km)} km`),
    average: (pct: number) => `średnio ${plNum(pct)} %`,
    steepest: (pct: number, km: number) => `najbardziej stromo ${plNum(pct)} % na 500 m, ${plNum(km)} km od początku`,
    highest: "Najwyższy punkt",
    lowest: "Najniższy punkt",
    planLabel: (name: string) => `Droga przez przełęcz ${name} widziana z góry, z zaznaczonymi zakrętami o 180 stopni`,
    planCaption: (len: number, straight: number, ratio: number) =>
      `Droga ma ${plNum(len)} km. W linii prostej końce dzieli ${plNum(straight)} km, więc droga jest ${plNum(ratio)} razy dłuższa.`,
    bends: (n: number, circles: number) =>
      `Zakręty o 180 stopni: ${n}. Łącznie droga skręca o ${plNum(circles)} × 360°.`,
    straightBar: (km: number) => `Linia prosta: ${plNum(km)} km`,
    roadBar: (km: number) => `Droga: ${plNum(km)} km`,
    north: "N",
    gentler: (name: string, road: string, pct: number, pins: number) =>
      `Łagodniej na tę samą trasę: ${name} (${road}), najbardziej stromo ${plNum(pct)} % na 500 m, zakręty o 180 stopni: ${pins}.`,
    source:
      "Źródło: sieć dróg w [NVDB](https://nvdb.no/), bazie danych dróg Statens vegvesen (NLOD). Zobacz drogę w [Vegkart](https://vegkart.atlas.vegvesen.no/). Nachylenie to średnia na 500 m, więc krótkie podjazdy mogą być bardziej strome. Zakręt o 180 stopni (serpentyna) to zakręt o 150 stopni lub więcej na odcinku 160 m.",
    credit: "Podjazd i zakręty: NVDB, Statens vegvesen (NLOD).",
    gap: {
      "no-ends": "Nie możemy jeszcze zmierzyć podjazdu i zakrętów: dane, które czytamy od Statens vegvesen, nie mówią, gdzie odcinek się zaczyna i kończy.",
      "no-road-line": "Przy ostatniej próbie NVDB, baza danych dróg Statens vegvesen, nie miała ciągłej linii drogi między końcami odcinka, więc brakuje podjazdu i zakrętów. Próbujemy ponownie co tydzień.",
      "not-measured": "Nie zmierzyliśmy jeszcze tej przełęczy. Co 15 minut mierzymy kilka, więc zajrzyj później.",
      "unavailable": "Nie udało się teraz wczytać podjazdu i zakrętów. Spróbuj za chwilę.",
    } as Record<ClimbGap, string>,
  },
  lt: {
    h: "Kilimas ir posūkiai",
    lead: "Išmatuota pagal paties kelio liniją su NVDB aukščiais, tarp Statens vegvesen nustatytos perėjos atkarpos galų.",
    side: { north: "šiaurė", south: "pietūs", east: "rytai", west: "vakarai" } as Record<Side, string>,
    from: (s: string) => `Iš ${({ "šiaurė": "šiaurės", "pietūs": "pietų", "rytai": "rytų", "vakarai": "vakarų" } as Record<string, string>)[s] ?? s}`,
    profileLabel: (name: string) => `Aukščio profilis: ${name}`,
    stretched: "Aukščiai ištempti, kad būtų matyti. Oranžinė dalis yra stačiausias pusė kilometro iš kiekvienos pusės.",
    top: (m: number) => `${m} m virš jūros lygio`,
    climb: (m: number, km: number) => (m < 20 ? "Beveik lygu iki pat viršaus." : `${m} m aukštyn per ${ltNum(km)} km`),
    average: (pct: number) => `vidutiniškai ${ltNum(pct)} %`,
    steepest: (pct: number, km: number) => `stačiausia ${ltNum(pct)} % per 500 m, ${ltNum(km)} km nuo pradžios`,
    highest: "Aukščiausias taškas",
    lowest: "Žemiausias taškas",
    planLabel: (name: string) => `Kelias per perėją ${name} iš viršaus, su pažymėtais serpantinais`,
    planCaption: (len: number, straight: number, ratio: number) =>
      `Kelio ilgis ${ltNum(len)} km. Tiesia linija galai nutolę ${ltNum(straight)} km, tad kelias ${ltNum(ratio)} karto ilgesnis.`,
    bends: (n: number, circles: number) =>
      `Serpantinų: ${n}. Iš viso kelias pasisuka ${ltNum(circles)} × 360°.`,
    straightBar: (km: number) => `Tiesia linija: ${ltNum(km)} km`,
    roadBar: (km: number) => `Kelias: ${ltNum(km)} km`,
    north: "Š",
    gentler: (name: string, road: string, pct: number, pins: number) =>
      `Švelnesnis kelias tai pačiai kelionei: ${name} (${road}), stačiausia ${ltNum(pct)} % per 500 m, serpantinų: ${pins}.`,
    source:
      "Šaltinis: kelių tinklas [NVDB](https://nvdb.no/), Statens vegvesen kelių duomenų bazėje (NLOD). Kelią galite pamatyti [Vegkart](https://vegkart.atlas.vegvesen.no/). Nuolydis yra 500 m vidurkis, todėl trumpi įkalnės ruožai gali būti statesni. Serpantinas yra 150 laipsnių ar didesnis posūkis 160 m atkarpoje.",
    credit: "Kilimas ir posūkiai: NVDB, Statens vegvesen (NLOD).",
    gap: {
      "no-ends": "Kol kas negalime išmatuoti kilimo ir posūkių: Statens vegvesen duomenyse, kuriuos skaitome, nenurodyta, kur atkarpa prasideda ir baigiasi.",
      "no-road-line": "Paskutinį kartą bandant NVDB, Statens vegvesen kelių duomenų bazėje, nebuvo ištisinės kelio linijos tarp atkarpos galų, todėl kilimo ir posūkių nėra. Bandome iš naujo kas savaitę.",
      "not-measured": "Šios perėjos dar neišmatavome. Kas 15 minučių išmatuojame po kelias, tad užsukite vėliau.",
      "unavailable": "Šiuo metu nepavyko įkelti kilimo ir posūkių. Bandykite po kurio laiko.",
    } as Record<ClimbGap, string>,
  },
};
