/**
 * Pricing / offer engine (clean-room).
 * Spec: docs/specs/project-pricing.md
 * RE: iso_re_artifacts/BINARY_RE_WINPRJ_WINPRICE.md §3
 */

export type {
  OfferLine,
  Offer,
  OfferItemGroup,
  OfferGetCode,
  QuotationSetup,
  OfferData,
  SupplierPrintFilter,
  CostSalesPrice,
  MarginStep,
  ProfitSettings,
} from "./offer.js";

export {
  createEmptyOffer,
  createOffer,
  calculateOfferMargin,
  recalcTotals,
  updateTotalDiscount,
  addOfferLine,
  addSideGroup,
  offerMarginValue,
  offerMinSalesPrice,
  getMarginValue,
  getMinSalesPrice,
  createMarginStepArray,
  createProfitAmounts,
} from "./offer.js";

export type {
  ProfitAmounts,
  MarginStepArray,
} from "./profit.js";

export type { QuoteLine } from "@studiocad/shared";

export {
  captureOffer,
  restoreOffer,
  withQuoteExtras,
  readOfferQuoteExtras,
  type OfferSnapshot,
  type OfferQuoteExtras,
  type QuoteVersionExtra,
  type QuoteVersionTrigger,
} from "./offerSnapshot.js";

export {
  parseCalculatorExpression,
  applyPriceOffsets,
  computeGlobalOffsetAmount,
} from "./calculator.js";

export type {
  PriceBookOverrides,
  PriceBookDocument,
  PriceBookPriceSource,
  PriceBookInfoView,
} from "./priceBook.js";

export {
  PRICE_BOOK_HONESTY,
  createEmptyPriceBook,
  mergePriceBookLayers,
  getPriceBookOverride,
  resolveUnitPriceFromPriceBook,
  buildPriceBookInfo,
  setPriceBookOverride,
  clearPriceBookOverride,
  parsePriceBookDocument,
  stringifyPriceBookDocument,
} from "./priceBook.js";
