// No imports, so the chat view (ui/pass-profile) can link to a pass page too.
/** A URL slug from a name: lower case, Norwegian letters spelled out, anything else a dash. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
