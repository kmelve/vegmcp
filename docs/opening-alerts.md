# Opening alerts: one email when the pass opens

**Off.** On the page of a pass that is closed, closed at times or in convoy driving, a visitor can ask for one email when it opens. No account. The code is in the repo, but nothing shows, nothing is stored and nothing is sent until the site's owner sets all four variables below. Without them the form isn't drawn, `/varsel/` answers 404 and the 15-minute job skips the step.

## How it works

1. The visitor gives an address and picks 24 or 72 hours. The address is stored as unconfirmed and gets one email with a confirm link and a stop link. No other email goes out before the visitor confirms.
2. The links open a page with a button. The change happens when the button is pressed, so a mail scanner that opens links can't confirm or stop anything.
3. After each 15-minute status run, the job sends one email for every confirmed watch whose pass is now open (also "open, warning") and deletes the row. An opening is known up to 15 minutes late, and an opening shorter than that can be missed.
4. When the time is up, one email says that the alert is over, with the last status, or that we don't know it when the last read is older than 35 minutes. Then the row is deleted.
5. An unconfirmed address is deleted by the first run after an hour. An email that can't be sent is tried again every run, and the row is deleted 6 hours after the alert's end at the latest.

Limits: 3 alerts per address, 5 requests per IP address per day and 5 confirmation emails per address per day. The form gives the same answer whether or not an address already has an alert. The code is `agent/lib/alerts.ts` (storage, limits, sending), `agent/lib/alert-mails.ts` (the emails), `web/src/lib/alerts.ts` and `web/src/pages/varsel.astro` (the pages) and `web/src/components/OpensAlert.astro` (the form).

## Turning it on

These are the owner's steps. Do them in this order.

1. **Account.** Make an account with an email provider. The code is written for [Resend](https://resend.com/); another one needs a new `SendMail` in `agent/lib/alerts.ts`. Check its sending limit (per day and per second) against a busy closure, where one storm can mean a few hundred emails at once, and pick EU storage if it offers it. Accept its data processing agreement.
2. **DNS.** Add the sending domain with the provider and set the SPF and DKIM records it gives you. Add a DMARC record too (`_dmarc`, start with `v=DMARC1; p=none`). Wait until the provider says the domain is verified. Turn off open and click tracking: a tracked link would send the token through the provider.
3. **Legal basis.** Check the draft below, the legal basis above all, and fill in the provider's name, where it stores data and how long it keeps its own log of sent emails.
4. **Privacy page.** Add the section below to `web/src/content/privacy.ts` in all four languages, and move the date there (`UPDATED`). Change the "Your rights" section too: it says that we hold nothing tied to you as a person apart from a webhook address. Change the lead if it no longer fits. Merge it together with step 5, so that the page is true on both sides of the switch.
5. **Settings.** In Vercel, for Production only, set these and redeploy:

   | Variable | Value |
   | --- | --- |
   | `VEGMCP_ALERTS` | `on` |
   | `VEGMCP_MAIL_KEY` | the provider's API key, allowed to send only |
   | `VEGMCP_MAIL_FROM` | the sender, such as `vegmcp <varsel@example.com>` on your verified domain |
   | `DATABASE_URL` | already set for the history log |

6. **Test.** Open the page of a closed pass, ask with your own address, confirm, and stop it again. Then ask once more and let one run to the end. Look in the spam folder, and check that the Vercel log line starting with `opening alerts:` shows no `failed`.
7. **Docs.** Say on the about page, in the README and in `web/public/llms.txt` that the site has this. They don't today, since it's off.

**Turning it off:** remove `VEGMCP_ALERTS` and redeploy. The job no longer cleans up after that, so delete the stored addresses yourself: `drop table opening_alerts, opening_alert_salts, opening_alert_requests;`

**Good to know:** the links in the emails hold a token, and Vercel's request log can show a link's full address for an hour. Someone who can read that log could confirm or stop an alert, but the page never shows the email address.

## The tables

Made by the code the first time someone uses the form or the job runs with the feature on. Nobody needs to run this by hand.

```sql
create table if not exists opening_alerts (
  id text primary key,
  email text not null,
  item_id text not null,
  name text not null,
  road text not null,
  slug text not null,
  lang text not null,
  state text not null,
  token_hash text not null unique,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  claimed_at timestamptz
);
create table if not exists opening_alert_salts (
  day date primary key,
  salt text not null
);
create table if not exists opening_alert_requests (
  day date not null,
  who text not null,
  n integer not null,
  primary key (day, who)
)
```

## Draft text for the privacy page

Not live. `[PROVIDER]`, `[PLACE]` and `[DAYS]` are for the owner to fill in, and so is the legal basis: **consent (GDPR article 6(1)(a)) is a suggestion that the owner must check.** The Polish and Lithuanian texts haven't been read by a native speaker.

### Norwegian (nb)

**Beskjed på e-post når en fjellovergang åpner**

Ber du om beskjed når en fjellovergang åpner, lagrer vi e-postadressen din, hvilken fjellovergang det gjelder, språket ditt, når du ba om det og når varselet går ut. Vi bruker det bare til å sende deg en e-post der du bekrefter, og så én e-post når fjellovergangen åpner eller tiden er ute.

Adressen slettes når den siste e-posten er sendt, eller når du stopper varselet med lenken i den første e-posten. Bekrefter du ikke, slettes den etter omtrent en time. Et varsel varer i 24 eller 72 timer. Får vi ikke sendt e-posten, prøver vi igjen i opptil seks timer etter det, og så slettes adressen.

For å hindre misbruk teller vi forespørsler per dag med en kode laget av IP-adressen og en kode laget av e-postadressen, sammen med et tilfeldig tall som byttes hver dag. Tallet og kodene slettes dagen etter.

Adressen lagres i Neon i EU. [PROVIDER] sender e-posten for oss som databehandler, lagrer i [PLACE] og sletter sin egen logg etter [DAYS] dager. Behandlingsgrunnlaget er samtykket ditt, som du kan trekke når som helst ved å stoppe varselet.

### English (en)

**An email when a mountain pass opens**

If you ask to hear when a mountain pass opens, we store your email address, which pass it is about, your language, when you asked and when the alert ends. We use it only to send you one email to confirm, and then one email when the pass opens or the time is up.

The address is deleted once the last email is sent, or when you stop the alert with the link in the first email. If you don't confirm, it's deleted after about an hour. An alert lasts 24 or 72 hours. If we can't send the email, we keep trying for up to six hours after that, and then the address is deleted.

To prevent abuse, we count requests per day with a code made from the IP address and a code made from the email address, together with a random value that changes every day. The value and the codes are deleted the day after.

The address is stored in Neon in the EU. [PROVIDER] sends the email for us as a data processor, stores data in [PLACE] and deletes its own log after [DAYS] days. The legal basis is your consent, which you can withdraw at any time by stopping the alert.

### Polish (pl)

**E-mail, gdy przełęcz zostanie otwarta**

Jeśli poprosisz o wiadomość, gdy przełęcz zostanie otwarta, przechowujemy twój adres e-mail, informację, której przełęczy to dotyczy, twój język, czas prośby i czas wygaśnięcia powiadomienia. Używamy tego tylko po to, by wysłać ci e-mail z prośbą o potwierdzenie, a potem jeden e-mail, gdy przełęcz zostanie otwarta lub minie czas.

Adres usuwamy po wysłaniu ostatniego e-maila albo gdy wyłączysz powiadomienie linkiem z pierwszego e-maila. Bez potwierdzenia usuwamy go po około godzinie. Powiadomienie jest aktywne przez 24 lub 72 godziny. Jeśli nie uda się wysłać e-maila, próbujemy jeszcze do sześciu godzin później, a potem usuwamy adres.

Aby zapobiec nadużyciom, liczymy prośby dziennie za pomocą kodu utworzonego z adresu IP i kodu utworzonego z adresu e-mail, razem z losową wartością, która zmienia się codziennie. Wartość i kody usuwamy następnego dnia.

Adres jest przechowywany w Neon w UE. [PROVIDER] wysyła e-mail w naszym imieniu jako podmiot przetwarzający, przechowuje dane w [PLACE] i usuwa własne logi po [DAYS] dniach. Podstawą prawną jest twoja zgoda, którą możesz wycofać w każdej chwili, wyłączając powiadomienie.

### Lithuanian (lt)

**El. laiškas, kai perėja atidaroma**

Jei paprašote pranešti, kai perėja bus atidaryta, saugome jūsų el. pašto adresą, kuri tai perėja, jūsų kalbą, kada paprašėte ir kada pranešimas baigiasi. Tai naudojame tik tam, kad išsiųstume laišką su prašymu patvirtinti, o tada vieną laišką, kai perėja bus atidaryta arba baigsis laikas.

Adresą ištriname išsiuntę paskutinį laišką arba kai išjungiate pranešimą pirmojo laiško nuoroda. Jei nepatvirtinate, ištriname maždaug po valandos. Pranešimas galioja 24 arba 72 valandas. Jei laiško išsiųsti nepavyksta, dar bandome iki šešių valandų po to, o tada adresą ištriname.

Kad išvengtume piktnaudžiavimo, skaičiuojame dienos prašymus pagal kodą, sudarytą iš IP adreso, ir kodą, sudarytą iš el. pašto adreso, kartu su atsitiktine reikšme, kuri keičiasi kasdien. Reikšmę ir kodus ištriname kitą dieną.

Adresas saugomas „Neon“ ES. [PROVIDER] siunčia laišką mūsų vardu kaip duomenų tvarkytojas, saugo duomenis [PLACE] ir savo žurnalą ištrina po [DAYS] dienų. Teisinis pagrindas yra jūsų sutikimas, kurį galite bet kada atšaukti išjungdami pranešimą.
