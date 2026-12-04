/**
 * Lecture des réponses de la fonction company_lookup de la base : une entreprise retrouvée par son numéro de TVA.
 *  - source « kbo » : le texte de la fiche publique de la Banque-Carrefour des Entreprises, une barre verticale
 *    entre deux cellules (« Statut:|Actif|…|Dénomination:|NDU CONSTRUCT|… ») ;
 *  - source « vies » : le nom et l'adresse rendus par la validation TVA européenne.
 * Fichier sans import : il s'essaie hors de l'application (node --test src/lib/companyLookup.test.mjs).
 */
export interface CompanyLookup {
  status: "found" | "not_found" | "unknown" | "invalid";
  source?: "kbo" | "vies";
  vat: string;
  text?: string;
  name?: string | null;
  address?: string | null;
}

export interface CompanyInfo {
  /** Dénomination, suivie de l'abréviation de la forme légale quand elle est connue (« NDU CONSTRUCT SRL »). */
  name: string;
  legalForm: string;
  /** vrai : active ; faux : arrêtée ; null : le registre ne le dit pas */
  active: boolean | null;
  address: string;
  postal_code: string;
  city: string;
  phone: string;
  email: string;
  website: string;
}

const NAMED: Record<string, string> = {
  amp: "&", nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">", laquo: "«", raquo: "»", euro: "€", deg: "°", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘",
  agrave: "à", aacute: "á", acirc: "â", auml: "ä", atilde: "ã", aring: "å", aelig: "æ", ccedil: "ç", egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï", ntilde: "ñ", ograve: "ò", oacute: "ó", ocirc: "ô", ouml: "ö", otilde: "õ", oslash: "ø", oelig: "œ",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü", yacute: "ý", yuml: "ÿ", szlig: "ß",
};
/** Entités HTML d'un texte (« F&eacute;d&eacute;ral », « &#233; ») ; une majuscule suit celle de l'entité (« &Ouml; »). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : all;
    }
    const lower = NAMED[code.toLowerCase()];
    if (lower === undefined) return all;
    return code[0] !== code[0].toLowerCase() && NAMED[code] === undefined ? lower.toUpperCase() : lower;
  });
}

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const NONE = /^pas de données/i;

/** Abréviations des formes légales courantes, telles qu'on les écrit sur une facture. */
const LEGAL_FORMS: [RegExp, string][] = [
  [/^société à responsabilité limitée/i, "SRL"],
  [/^société privée à responsabilité limitée/i, "SPRL"],
  [/^société anonyme/i, "SA"],
  [/^société coopérative/i, "SC"],
  [/^société en nom collectif/i, "SNC"],
  [/^société en commandite/i, "SComm"],
  [/^association sans but lucratif/i, "ASBL"],
  [/^association internationale sans but lucratif/i, "AISBL"],
  [/^fondation privée/i, "Fondation privée"],
];
export const legalFormShort = (form: string) => LEGAL_FORMS.find(([re]) => re.test(form.trim()))?.[1] ?? "";

/** Fiche publique de la BCE → champs du carnet. Rend null si le texte n'a ni dénomination ni nom. */
export function parseKboText(text: string): CompanyInfo | null {
  const cells = decodeEntities(text ?? "").split("|").map(tidy).filter(Boolean);
  // Valeurs qui suivent un libellé (« Adresse du siège: » est suivi de la rue, puis du code postal et de la localité).
  const after = (label: RegExp, n = 1): string[] => {
    const i = cells.findIndex((c) => label.test(c));
    return i < 0 ? [] : cells.slice(i + 1, i + 1 + n);
  };
  const value = (label: RegExp) => {
    const v = after(label)[0] ?? "";
    return NONE.test(v) || /:$/.test(v) ? "" : v;
  };
  const denomination = value(/^(dénomination|nom)\s*:$/i);
  if (!denomination) return null;
  const status = value(/^statut\s*:$/i).toLowerCase();
  const legalForm = value(/^forme légale\s*:$/i);
  const short = legalFormShort(legalForm);
  const [street = "", town = ""] = after(/^adresse du siège\s*:$/i, 2);
  const place = /^(\d{4})\s+(.+)$/.exec(town);
  const email = value(/^e-?mail\s*:$/i);
  const site = value(/^adresse web\s*:$/i);
  return {
    name: short && !new RegExp(`\\b${short}\\b`, "i").test(denomination) ? `${denomination} ${short}` : denomination,
    legalForm,
    active: status.startsWith("actif") ? true : status ? false : null,
    address: NONE.test(street) || /:$/.test(street) ? "" : street,
    postal_code: place ? place[1] : "",
    city: place ? place[2] : "",
    phone: value(/^numéro de téléphone\s*:$/i),
    email: email.includes("@") ? email : "",
    website: /\.[a-z]{2,}/i.test(site) ? site : "",
  };
}

/** Réponse VIES → champs du carnet. L'adresse arrive en lignes, la dernière porte le code postal et la localité. */
export function parseVies(name: string | null | undefined, address: string | null | undefined): CompanyInfo | null {
  const lines = (address ?? "").split(/\n+/).map(tidy).filter(Boolean);
  const last = lines.length > 1 ? lines[lines.length - 1] : "";
  const place = /^((?:[A-Z]{1,2}-)?[0-9][0-9A-Z -]{2,8}?)\s+(\D.*)$/.exec(last);
  const info: CompanyInfo = {
    name: tidy(name ?? ""),
    legalForm: "",
    active: true,
    address: (place ? lines.slice(0, -1) : lines).join(", "),
    postal_code: place ? place[1] : "",
    city: place ? place[2] : "",
    phone: "",
    email: "",
    website: "",
  };
  return info.name || info.address ? info : null;
}

export function companyOf(r: CompanyLookup | null | undefined): CompanyInfo | null {
  if (!r || r.status !== "found") return null;
  return r.source === "kbo" ? parseKboText(r.text ?? "") : parseVies(r.name, r.address);
}
