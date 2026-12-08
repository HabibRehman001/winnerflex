/**
 * Wave 8 · Multi-language quote / print string packs (W8-D).
 *
 * Static locale tables for quote HTML, print sheets, and CSV headers.
 * Active locale is the Global settings locale (W8-A) — one localStorage /
 * project-prefs source of truth.
 *
 * Honesty: hand-rolled dicts only — not a Flex Cloud translation service.
 * UI chrome may stay English; these strings apply to quote/print output.
 */

import {
  getQuoteLocale,
  useGlobalSettingsStore,
  type QuoteLocaleCode,
} from "./globalSettingsStore.js";

export const QUOTE_LOCALE_STORAGE_KEY = "studiocad.quote-locale.v1";

export const QUOTE_LOCALE_HONESTY =
  "Quote/print labels use static string packs (en/de/fr/nl). Missing keys fall back to English. UI chrome may stay English — not a Flex Cloud translation service.";

export type QuoteLocaleId = QuoteLocaleCode;

export const QUOTE_LOCALE_IDS: readonly QuoteLocaleId[] = [
  "en",
  "de",
  "fr",
  "nl",
] as const;

export const QUOTE_LOCALE_LABELS: Record<QuoteLocaleId, string> = {
  en: "English",
  de: "Deutsch",
  fr: "Français",
  nl: "Nederlands",
};

/** Keys used on quote / print / CSV surfaces. */
export type QuotePrintKey =
  | "offerTitle"
  | "project"
  | "snapshot"
  | "validUntil"
  | "followUp"
  | "reminder"
  | "customer"
  | "status"
  | "code"
  | "description"
  | "qty"
  | "discPct"
  | "unit"
  | "total"
  | "notes"
  | "noQuoteLines"
  | "subtotal"
  | "lineDiscounts"
  | "discount"
  | "tax"
  | "margin"
  | "grandTotal"
  | "globalOffset"
  | "plan"
  | "elevationSection"
  | "quoteSummary"
  | "worktopPlan"
  | "printSheetMeta"
  | "whiteboardMarks"
  | "worktopSheetMeta"
  | "worktopManufacturing"
  | "manufacturingSchedule"
  | "dimsMm"
  | "joints"
  | "sideboards"
  | "waterfalls"
  | "cutouts"
  | "overhang"
  | "edge"
  | "splash"
  | "bomCodes"
  | "noWorktops"
  | "coveringPlan"
  | "kind"
  | "name"
  | "dimsWxDxHMm"
  | "trimMm"
  | "room"
  | "furniturePlan"
  | "installPlan"
  | "posNum"
  | "height"
  | "note"
  | "xyMm"
  | "noFurniture"
  | "noInstall"
  | "techSheetMeta"
  | "template"
  | "honestyPrint"
  | "honestyCombined"
  | "honestyTech"
  | "honestyCovering"
  | "honestyWorktopManufacturing"
  | "combinedSumTitle"
  | "combinedSideTitle"
  | "alternatives"
  | "noLines"
  | "unitSuffixMm"
  | "csvSource"
  | "csvCode"
  | "csvDescription"
  | "csvQuantity"
  | "csvUnitPrice"
  | "csvDiscountPct"
  | "csvOffsetPct"
  | "csvOffsetFixed"
  | "csvNotes"
  | "csvLineTotal"
  | "csvSubtotal"
  | "csvLineDiscount"
  | "csvGlobalOffset"
  | "csvDiscount"
  | "csvTax"
  | "csvGrandTotal"
  | "csvMargin"
  | "csvGrandTotalLabel"
  | "paymentSchedule"
  | "honestyPayment"
  | "payStage"
  | "payPct"
  | "payAmount"
  | "payDue"
  | "deposit"
  | "depositFixed"
  | "depositDue"
  | "depositPctLabel"
  | "depositFixedHint"
  | "stageLabel"
  | "addPaymentStage"
  | "paymentPreview";

export type QuotePrintPack = Record<QuotePrintKey, string>;

const EN: QuotePrintPack = {
  offerTitle: "StudioCAD Offer",
  project: "Project",
  snapshot: "Snapshot",
  validUntil: "Valid until",
  followUp: "Follow-up",
  reminder: "Reminder",
  customer: "Customer",
  status: "Status",
  code: "Code",
  description: "Description",
  qty: "Qty",
  discPct: "Disc %",
  unit: "Unit",
  total: "Total",
  notes: "Notes",
  noQuoteLines: "No quote lines",
  subtotal: "Subtotal",
  lineDiscounts: "Line disc. (in subtotal)",
  discount: "Discount",
  tax: "Tax",
  margin: "Margin",
  grandTotal: "Grand total",
  globalOffset: "Global offset",
  plan: "Plan",
  elevationSection: "Elevation / Section",
  quoteSummary: "Quote summary",
  worktopPlan: "Worktop plan",
  printSheetMeta: "StudioCAD print sheet",
  whiteboardMarks: "whiteboard marks included (local overlay)",
  worktopSheetMeta:
    "StudioCAD worktop manufacturing · slabs, codes, joints, cut-outs, edge/splash, overhang",
  worktopManufacturing: "Worktop manufacturing",
  manufacturingSchedule: "Manufacturing schedule",
  dimsMm: "Dims (mm)",
  joints: "Joints",
  sideboards: "Sideboards",
  waterfalls: "Waterfalls",
  cutouts: "Cut-outs",
  overhang: "Overhang (mm)",
  edge: "Edge",
  splash: "Splash",
  bomCodes: "BOM codes",
  noWorktops: "No worktops",
  coveringPlan: "Covering plan",
  kind: "Kind",
  name: "Name",
  dimsWxDxHMm: "Dims W×D×H (mm)",
  trimMm: "Trim (mm)",
  room: "Room",
  furniturePlan: "Furniture plan",
  installPlan: "Install plan",
  posNum: "Pos#",
  height: "Height",
  note: "Note",
  xyMm: "X,Y (mm)",
  noFurniture: "No furniture articles",
  noInstall: "No install symbols",
  techSheetMeta: "StudioCAD tech sheet",
  template: "Template",
  honestyPrint:
    "Browser HTML/print sheet — not a document vault or MSA add-on.",
  honestyCombined: "Local combined quote · no Flex Cloud sync",
  honestyTech: "Browser HTML/SVG print — not a document vault or MSA add-on.",
  honestyCovering:
    "Browser HTML/print sheet — not a document vault or MSA add-on.",
  honestyWorktopManufacturing:
    "Browser print sheet — not CNC post / stone CAM.",
  combinedSumTitle: "Combined quotation (sum)",
  combinedSideTitle: "Combined quotation (side-by-side)",
  alternatives: "Alternatives",
  noLines: "No lines",
  unitSuffixMm: "mm",
  csvSource: "source",
  csvCode: "code",
  csvDescription: "description",
  csvQuantity: "quantity",
  csvUnitPrice: "unit_price",
  csvDiscountPct: "discount_pct",
  csvOffsetPct: "offset_pct",
  csvOffsetFixed: "offset_fixed",
  csvNotes: "notes",
  csvLineTotal: "line_total",
  csvSubtotal: "SUBTOTAL",
  csvLineDiscount: "LINE_DISCOUNT",
  csvGlobalOffset: "GLOBAL_OFFSET",
  csvDiscount: "DISCOUNT",
  csvTax: "TAX",
  csvGrandTotal: "GRAND_TOTAL",
  csvMargin: "MARGIN",
  csvGrandTotalLabel: "GRAND_TOTAL",
  paymentSchedule: "Payment schedule",
  honestyPayment:
    "Local deposit / payment schedule only — not a payment gateway or accounting sync.",
  payStage: "Stage",
  payPct: "%",
  payAmount: "Amount",
  payDue: "Due",
  deposit: "Deposit",
  depositFixed: "Deposit (fixed)",
  depositDue: "On order / acceptance",
  depositPctLabel: "Deposit %",
  depositFixedHint: "Deposit fixed (0 = use %)",
  stageLabel: "Stage label",
  addPaymentStage: "Add payment stage",
  paymentPreview: "Preview",
};

const DE: QuotePrintPack = {
  offerTitle: "StudioCAD Angebot",
  project: "Projekt",
  snapshot: "Momentaufnahme",
  validUntil: "Gültig bis",
  followUp: "Nachfassung",
  reminder: "Erinnerung",
  customer: "Kunde",
  status: "Status",
  code: "Artikel",
  description: "Beschreibung",
  qty: "Menge",
  discPct: "Rabatt %",
  unit: "Einzelpreis",
  total: "Summe",
  notes: "Notizen",
  noQuoteLines: "Keine Angebotspositionen",
  subtotal: "Zwischensumme",
  lineDiscounts: "Positionsrabatt (in Zwischensumme)",
  discount: "Rabatt",
  tax: "MwSt.",
  margin: "Marge",
  grandTotal: "Gesamtsumme",
  globalOffset: "Globaler Aufschlag",
  plan: "Grundriss",
  elevationSection: "Ansicht / Schnitt",
  quoteSummary: "Angebotsübersicht",
  worktopPlan: "Arbeitsplattenplan",
  printSheetMeta: "StudioCAD Druckblatt",
  whiteboardMarks: "Whiteboard-Markierungen enthalten (lokale Überlagerung)",
  worktopSheetMeta:
    "StudioCAD Arbeitsplatten-Fertigung · Platten, Codes, Fugen, Ausschnitte, Kante/Spritzschutz, Überstand",
  worktopManufacturing: "Arbeitsplatten-Fertigung",
  manufacturingSchedule: "Fertigungsplan",
  dimsMm: "Maße (mm)",
  joints: "Fugen",
  sideboards: "Aufkantungen",
  waterfalls: "Wasserfälle",
  cutouts: "Ausschnitte",
  overhang: "Überstand (mm)",
  edge: "Kante",
  splash: "Spritzschutz",
  bomCodes: "Stücklisten-Codes",
  noWorktops: "Keine Arbeitsplatten",
  coveringPlan: "Belagsplan",
  kind: "Art",
  name: "Name",
  dimsWxDxHMm: "Maße B×T×H (mm)",
  trimMm: "Beschnitt (mm)",
  room: "Raum",
  furniturePlan: "Möbelplan",
  installPlan: "Installationsplan",
  posNum: "Pos.",
  height: "Höhe",
  note: "Hinweis",
  xyMm: "X,Y (mm)",
  noFurniture: "Keine Möbelartikel",
  noInstall: "Keine Installationssymbole",
  techSheetMeta: "StudioCAD Technikblatt",
  template: "Vorlage",
  honestyPrint:
    "Browser-HTML/Druckblatt — kein Dokumentenarchiv oder MSA-Zusatz.",
  honestyCombined: "Lokales Kombiangebot · kein Flex-Cloud-Sync",
  honestyTech:
    "Browser-HTML/SVG-Druck — kein Dokumentenarchiv oder MSA-Zusatz.",
  honestyCovering:
    "Browser-HTML/Druckblatt — kein Dokumentenarchiv oder MSA-Zusatz.",
  honestyWorktopManufacturing:
    "Browser-Druckblatt — kein CNC-Post / Stein-CAM.",
  combinedSumTitle: "Kombiniertes Angebot (Summe)",
  combinedSideTitle: "Kombiniertes Angebot (nebeneinander)",
  alternatives: "Alternativen",
  noLines: "Keine Positionen",
  unitSuffixMm: "mm",
  csvSource: "quelle",
  csvCode: "artikel",
  csvDescription: "beschreibung",
  csvQuantity: "menge",
  csvUnitPrice: "einzelpreis",
  csvDiscountPct: "rabatt_pct",
  csvOffsetPct: "aufschlag_pct",
  csvOffsetFixed: "aufschlag_fest",
  csvNotes: "notizen",
  csvLineTotal: "positionssumme",
  csvSubtotal: "ZWISCHENSUMME",
  csvLineDiscount: "POSITIONSRABATT",
  csvGlobalOffset: "GLOBALER_AUFSCHLAG",
  csvDiscount: "RABATT",
  csvTax: "MWST",
  csvGrandTotal: "GESAMTSUMME",
  csvMargin: "MARGE",
  csvGrandTotalLabel: "GESAMTSUMME",
  paymentSchedule: "Zahlungsplan",
  honestyPayment:
    "Nur lokaler Anzahlungs-/Zahlungsplan — kein Zahlungsgateway oder Buchhaltungs-Sync.",
  payStage: "Stufe",
  payPct: "%",
  payAmount: "Betrag",
  payDue: "Fällig",
  deposit: "Anzahlung",
  depositFixed: "Anzahlung (fest)",
  depositDue: "Bei Auftrag / Annahme",
  depositPctLabel: "Anzahlung %",
  depositFixedHint: "Anzahlung fest (0 = % nutzen)",
  stageLabel: "Stufenbezeichnung",
  addPaymentStage: "Zahlungsstufe hinzufügen",
  paymentPreview: "Vorschau",
};

const FR: QuotePrintPack = {
  offerTitle: "Offre StudioCAD",
  project: "Projet",
  snapshot: "Instantané",
  validUntil: "Valable jusqu’au",
  followUp: "Suivi",
  reminder: "Rappel",
  customer: "Client",
  status: "Statut",
  code: "Code",
  description: "Description",
  qty: "Qté",
  discPct: "Rem. %",
  unit: "Prix unit.",
  total: "Total",
  notes: "Notes",
  noQuoteLines: "Aucune ligne de devis",
  subtotal: "Sous-total",
  lineDiscounts: "Remises ligne (dans sous-total)",
  discount: "Remise",
  tax: "TVA",
  margin: "Marge",
  grandTotal: "Total TTC",
  globalOffset: "Ajustement global",
  plan: "Plan",
  elevationSection: "Élévation / Coupe",
  quoteSummary: "Récapitulatif devis",
  worktopPlan: "Plan plan de travail",
  printSheetMeta: "Feuille d’impression StudioCAD",
  whiteboardMarks: "marques tableau incluses (calque local)",
  worktopSheetMeta:
    "Feuille fabrication plan de travail · dalles, codes, joints, découpes, chant/crédence, débord",
  worktopManufacturing: "Fabrication plan de travail",
  manufacturingSchedule: "Nomenclature fabrication",
  dimsMm: "Cotes (mm)",
  joints: "Joints",
  sideboards: "Bandeaux",
  waterfalls: "Chutes",
  cutouts: "Découpes",
  overhang: "Débord (mm)",
  edge: "Chant",
  splash: "Crédence",
  bomCodes: "Codes BOM",
  noWorktops: "Aucun plan de travail",
  coveringPlan: "Plan de revêtement",
  kind: "Type",
  name: "Nom",
  dimsWxDxHMm: "Cotes L×P×H (mm)",
  trimMm: "Découpe (mm)",
  room: "Pièce",
  furniturePlan: "Plan mobilier",
  installPlan: "Plan d’installation",
  posNum: "Pos.",
  height: "Hauteur",
  note: "Note",
  xyMm: "X,Y (mm)",
  noFurniture: "Aucun article mobilier",
  noInstall: "Aucun symbole d’installation",
  techSheetMeta: "Feuille technique StudioCAD",
  template: "Modèle",
  honestyPrint:
    "Feuille HTML/impression navigateur — pas un coffre-fort documentaire ni MSA.",
  honestyCombined: "Devis combiné local · pas de sync Flex Cloud",
  honestyTech:
    "Impression HTML/SVG navigateur — pas un coffre-fort documentaire ni MSA.",
  honestyCovering:
    "Feuille HTML/impression navigateur — pas un coffre-fort documentaire ni MSA.",
  honestyWorktopManufacturing:
    "Feuille d’impression navigateur — pas de post-processeur CNC / CAM pierre.",
  combinedSumTitle: "Devis combiné (somme)",
  combinedSideTitle: "Devis combiné (côte à côte)",
  alternatives: "Alternatives",
  noLines: "Aucune ligne",
  unitSuffixMm: "mm",
  csvSource: "source",
  csvCode: "code",
  csvDescription: "description",
  csvQuantity: "quantite",
  csvUnitPrice: "prix_unitaire",
  csvDiscountPct: "remise_pct",
  csvOffsetPct: "ajustement_pct",
  csvOffsetFixed: "ajustement_fixe",
  csvNotes: "notes",
  csvLineTotal: "total_ligne",
  csvSubtotal: "SOUS_TOTAL",
  csvLineDiscount: "REMISE_LIGNE",
  csvGlobalOffset: "AJUSTEMENT_GLOBAL",
  csvDiscount: "REMISE",
  csvTax: "TVA",
  csvGrandTotal: "TOTAL_TTC",
  csvMargin: "MARGE",
  csvGrandTotalLabel: "TOTAL_TTC",
  paymentSchedule: "Échéancier de paiement",
  honestyPayment:
    "Échéancier d’acompte / paiement local uniquement — pas de passerelle de paiement ni sync comptable.",
  payStage: "Étape",
  payPct: "%",
  payAmount: "Montant",
  payDue: "Échéance",
  deposit: "Acompte",
  depositFixed: "Acompte (fixe)",
  depositDue: "À la commande / acceptation",
  depositPctLabel: "Acompte %",
  depositFixedHint: "Acompte fixe (0 = utiliser %)",
  stageLabel: "Libellé d’étape",
  addPaymentStage: "Ajouter une étape de paiement",
  paymentPreview: "Aperçu",
};

/** Dutch — omits csvGrandTotalLabel so EN fallback is exercised. */
const NL: Partial<QuotePrintPack> = {
  offerTitle: "StudioCAD Offerte",
  project: "Project",
  snapshot: "Snapshot",
  validUntil: "Geldig tot",
  followUp: "Opvolging",
  reminder: "Herinnering",
  customer: "Klant",
  status: "Status",
  code: "Code",
  description: "Omschrijving",
  qty: "Aantal",
  discPct: "Korting %",
  unit: "Stukprijs",
  total: "Totaal",
  notes: "Notities",
  noQuoteLines: "Geen offerte regels",
  subtotal: "Subtotaal",
  lineDiscounts: "Regelkorting (in subtotaal)",
  discount: "Korting",
  tax: "BTW",
  margin: "Marge",
  grandTotal: "Totaal incl.",
  globalOffset: "Globale toeslag",
  plan: "Plattegrond",
  elevationSection: "Aanzicht / Doorsnede",
  quoteSummary: "Offerteoverzicht",
  worktopPlan: "Werkbladplan",
  printSheetMeta: "StudioCAD afdrukblad",
  whiteboardMarks: "whiteboard-markeringen inbegrepen (lokale overlay)",
  worktopSheetMeta:
    "StudioCAD werkblad-fabricage · platen, codes, naden, uitsparingen, kant/spatwand, overstek",
  worktopManufacturing: "Werkblad-fabricage",
  manufacturingSchedule: "Fabricageschema",
  dimsMm: "Maten (mm)",
  joints: "Naden",
  sideboards: "Opstanden",
  waterfalls: "Watervallen",
  cutouts: "Uitsparingen",
  overhang: "Overstek (mm)",
  edge: "Kant",
  splash: "Spatwand",
  bomCodes: "BOM-codes",
  noWorktops: "Geen werkbladen",
  coveringPlan: "Bekledingsplan",
  kind: "Soort",
  name: "Naam",
  dimsWxDxHMm: "Maten B×D×H (mm)",
  trimMm: "Zaagsnede (mm)",
  room: "Ruimte",
  furniturePlan: "Meubelplan",
  installPlan: "Installatieplan",
  posNum: "Pos.",
  height: "Hoogte",
  note: "Opmerking",
  xyMm: "X,Y (mm)",
  noFurniture: "Geen meubelartikelen",
  noInstall: "Geen installatiesymbolen",
  techSheetMeta: "StudioCAD technisch blad",
  template: "Sjabloon",
  honestyPrint: "Browser HTML/afdrukblad — geen documentkluis of MSA-add-on.",
  honestyCombined: "Lokale gecombineerde offerte · geen Flex Cloud sync",
  honestyTech: "Browser HTML/SVG-afdruk — geen documentkluis of MSA-add-on.",
  honestyCovering:
    "Browser HTML/afdrukblad — geen documentkluis of MSA-add-on.",
  honestyWorktopManufacturing:
    "Browser-afdrukblad — geen CNC-post / steen-CAM.",
  combinedSumTitle: "Gecombineerde offerte (som)",
  combinedSideTitle: "Gecombineerde offerte (naast elkaar)",
  alternatives: "Alternatieven",
  noLines: "Geen regels",
  unitSuffixMm: "mm",
  csvSource: "bron",
  csvCode: "code",
  csvDescription: "omschrijving",
  csvQuantity: "aantal",
  csvUnitPrice: "stukprijs",
  csvDiscountPct: "korting_pct",
  csvOffsetPct: "toeslag_pct",
  csvOffsetFixed: "toeslag_vast",
  csvNotes: "notities",
  csvLineTotal: "regel_totaal",
  csvSubtotal: "SUBTOTAAL",
  csvLineDiscount: "REGELKORTING",
  csvGlobalOffset: "GLOBALE_TOESLAG",
  csvDiscount: "KORTING",
  csvTax: "BTW",
  csvGrandTotal: "TOTAAL",
  csvMargin: "MARGE",
  paymentSchedule: "Betalingsschema",
  honestyPayment:
    "Alleen lokaal aanbetalings-/betalingsschema — geen betaalgateway of boekhoudsynchronisatie.",
  payStage: "Fase",
  payPct: "%",
  payAmount: "Bedrag",
  payDue: "Vervaldag",
  deposit: "Aanbetaling",
  depositFixed: "Aanbetaling (vast)",
  depositDue: "Bij bestelling / acceptatie",
  depositPctLabel: "Aanbetaling %",
  depositFixedHint: "Vaste aanbetaling (0 = gebruik %)",
  stageLabel: "Fasenaam",
  addPaymentStage: "Betalingsfase toevoegen",
  paymentPreview: "Voorbeeld",
};

export const QUOTE_LOCALE_PACKS: Record<
  QuoteLocaleId,
  Partial<QuotePrintPack>
> = {
  en: EN,
  de: DE,
  fr: FR,
  nl: NL,
};

export function isQuoteLocaleId(v: unknown): v is QuoteLocaleId {
  return v === "en" || v === "de" || v === "fr" || v === "nl";
}

export function missingQuoteLocaleKeys(
  locale: QuoteLocaleId,
): QuotePrintKey[] {
  if (locale === "en") return [];
  const pack = QUOTE_LOCALE_PACKS[locale];
  return (Object.keys(EN) as QuotePrintKey[]).filter(
    (k) => pack[k] == null || pack[k] === "",
  );
}

export function quotePrintT(
  key: QuotePrintKey,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const pack = QUOTE_LOCALE_PACKS[locale];
  const hit = pack[key];
  if (hit != null && hit !== "") return hit;
  return EN[key];
}

export function getQuotePrintStrings(
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): QuotePrintPack {
  const out = { ...EN };
  const pack = QUOTE_LOCALE_PACKS[locale];
  for (const key of Object.keys(EN) as QuotePrintKey[]) {
    const hit = pack[key];
    if (hit != null && hit !== "") out[key] = hit;
  }
  return out;
}

export function techSheetTitle(
  template: "furniture" | "install" | "worktop" | "covering",
  locale?: QuoteLocaleId,
): string {
  const t = (k: QuotePrintKey) => quotePrintT(k, locale);
  switch (template) {
    case "furniture":
      return t("furniturePlan");
    case "install":
      return t("installPlan");
    case "worktop":
      return t("worktopPlan");
    case "covering":
      return t("coveringPlan");
  }
}

/** Active quote/print locale — shared with Global settings (W8-A). */
export function getActiveQuoteLocale(): QuoteLocaleId {
  return getQuoteLocale();
}

export function setActiveQuoteLocale(locale: QuoteLocaleId): void {
  useGlobalSettingsStore.getState().setLocale(locale);
}

/**
 * React hook facade over Global settings locale so Offer / Quote / Settings
 * share one persisted preference (localStorage + optional .scproj prefs).
 */
export function useQuoteLocaleStore<T>(
  selector: (s: {
    locale: QuoteLocaleId;
    setLocale: (locale: QuoteLocaleId) => void;
  }) => T,
): T {
  return useGlobalSettingsStore((s) =>
    selector({ locale: s.locale, setLocale: s.setLocale }),
  );
}
