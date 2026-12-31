// The website's half of "one message when it opens" (agent/lib/alerts.ts): whether the form shows,
// and what /varsel/ does with a request. Off, and a 404, until the owner sets the four variables.
//
// Links in emails only open a page with a button. The change happens when the button is pressed (a
// POST), so a mail scanner that opens every link can't confirm or stop a watch.
import { alertsConfig, alertLang, canWatch, confirmAlert, isToken, peekAlert, requestAlert, resendSender, safeError, stopAlert, type AlertRequest, type SendMail, type Watch } from "../../../agent/lib/alerts";
import type { Db } from "../../../agent/lib/history";
import { formPostAllowed } from "../../hosts.mjs";
import type { AlertView } from "../content/alerts";
import type { Lang } from "../content/langs";

export const ALERT_PATH = "/varsel/";
/** The hidden field that people never see. A script that fills every field gives itself away. */
export const TRAP = "leave_empty";
/** Tokens are in these pages' addresses: keep them out of caches, search engines and the Referer header. */
export const ALERT_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};

type Env = Record<string, string | undefined>;
/** The layout check's made-up site (VEGMCP_WEB_FIXTURES=1 and no DATABASE_URL) draws the form and the pages, and sends and stores nothing. */
const drawOnly = (env: Env) => env.VEGMCP_WEB_FIXTURES === "1" && !env.DATABASE_URL;
/** Whether a pass page shows the form, for a pass in this state. */
export const showAlertForm = (state: string, env: Env = process.env): boolean => canWatch(state) && (alertsConfig(env) !== null || drawOnly(env));

export interface AlertPage {
  view: AlertView;
  status: number;
  watch?: Watch | null;
  /** For the button on the page: which change it makes, and the token it carries. */
  token?: string;
  slug?: string;
}
export type AlertAnswer = { off: true } | { redirect: string } | { page: AlertPage };

export interface AlertDeps {
  db: () => Promise<Db>;
  send?: SendMail;
  /** The pass by its slug, from our log and the live read. */
  pass: (slug: string) => Promise<AlertRequest["pass"]>;
  /** The least time a request takes, so the wait doesn't tell whether an email went out. */
  minMs?: number;
  now?: Date;
}

const RESULTS: AlertView[] = ["sent", "invalid", "limit", "no-pass", "not-closed", "failed", "cross-site", "unavailable"];
const cleanSlug = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{1,120}$/.test(v) ? v : undefined);
/** Vercel sets x-forwarded-for itself, so its first address is the visitor's. */
const ipOf = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";

const FIXTURE_WATCH: Watch = { name: "Kvalsund bru - Hammerfest", road: "Rv94", slug: "kvalsund-bru-hammerfest", until: new Date("2027-01-02T12:00:00Z") };

export const langOf = (raw: unknown): Lang => alertLang(raw);

/** Answers a GET or a POST to /varsel/. */
export async function answerAlert(request: Request, deps: AlertDeps, env: Env = process.env): Promise<AlertAnswer> {
  const config = alertsConfig(env);
  const url = new URL(request.url);
  const q = url.searchParams;

  if (request.method !== "POST") {
    const draw = !config && drawOnly(env);
    if (!config && !draw) return { off: true };
    const act = q.get("do");
    if (act === "confirm" || act === "stop") {
      const token = q.get("t") ?? "";
      const ask = act === "confirm" ? "ask-confirm" : "ask-stop";
      if (draw) return { page: { view: ask, status: 200, watch: FIXTURE_WATCH, token: "", slug: FIXTURE_WATCH.slug } };
      if (!isToken(token)) return { page: { view: "gone", status: 404 } };
      return attempt(async () => {
        const watch = await peekAlert(await deps.db(), token, deps.now);
        return watch ? { view: ask, status: 200, watch, token, slug: watch.slug } : { view: "gone", status: 404 };
      });
    }
    const r = RESULTS.find((v) => v === q.get("r"));
    return { page: r ? { view: r, status: 200, slug: cleanSlug(q.get("p")) } : { view: "gone", status: 404 } };
  }

  if (!config) return { off: true };
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { page: { view: "unavailable", status: 400 } };
  }
  const act = form.get("do");
  if (act === "confirm" || act === "stop") {
    // No origin check here: only someone holding the emailed token can make this change.
    const token = String(form.get("t") ?? "");
    return attempt(async () => {
      const db = await deps.db();
      const watch = act === "confirm" ? await confirmAlert(db, token, deps.now) : await stopAlert(db, token);
      if (!watch) return { view: "gone", status: 404 };
      return act === "confirm" ? { view: "confirmed", status: 200, watch, token, slug: watch.slug } : { view: "stopped", status: 200, slug: watch.slug };
    });
  }

  const slug = cleanSlug(form.get("pass"));
  const lang = langOf(form.get("lang"));
  // Send the browser on to a plain page, so a reload doesn't ask again.
  const to = (view: AlertView): AlertAnswer => ({ redirect: `${ALERT_PATH}?r=${view}&lang=${lang}${slug ? `&p=${slug}` : ""}` });
  // Astro's own check of form posts is off (web/hosts.mjs), so refuse other sites' forms here.
  if (!formPostAllowed(request.headers)) return to("cross-site");
  if (form.get(TRAP)) return to("sent");
  const work = async (): Promise<AlertView> => {
    try {
      const pass = slug ? await deps.pass(slug) : null;
      const req: AlertRequest = { email: form.get("email"), hours: form.get("hours"), lang, pass, ip: ipOf(request.headers) };
      return await requestAlert(await deps.db(), req, deps.send ?? resendSender(config), deps.now);
    } catch (err) {
      console.error(safeError(err).message);
      return "unavailable";
    }
  };
  const [view] = await Promise.all([work(), new Promise((r) => setTimeout(r, deps.minMs ?? 1500))]);
  return to(view);
}

async function attempt(fn: () => Promise<AlertPage>): Promise<AlertAnswer> {
  try {
    return { page: await fn() };
  } catch (err) {
    console.error(safeError(err).message);
    return { page: { view: "unavailable", status: 503 } };
  }
}

/** The real log and live read. Imported when needed, so the tests can use this file without a database package. */
export const liveDeps: AlertDeps = {
  db: async () => {
    const { db } = await import("./roads");
    const sql = db();
    if (!sql) throw new Error("no database");
    return { query: (text, params) => sql.unsafe(text, (params ?? []) as never[]) as never };
  },
  pass: async (slug) => {
    const { getItem } = await import("./roads");
    const found = await getItem("pass", slug);
    if (!found) return null;
    // The same status the pass page shows: the live read, else the log.
    const { loadItem } = await import("./board");
    const live = await loadItem("pass", found.item.name, found.item.road);
    const { itemId, name, road } = found.item;
    return { itemId, name, road, slug, state: live?.state ?? found.item.state };
  },
};
