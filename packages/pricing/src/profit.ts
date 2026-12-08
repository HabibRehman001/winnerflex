/**
 * Min-sales floor + stepped margins — docs/specs/project-pricing.md
 * Behavioural ref: BINARY_RE_WINPRJ_WINPRICE.md (GetMinSalesPrice / GetMarginValue)
 */

export interface CostSalesPrice {
  cost: number;
  sales: number;
}

export interface ProfitSettings {
  /** When true, apply multi-band uplift (up to 5 bands). */
  useBandUplift: boolean;
  bands: number[];
  /** Optional band multipliers (percent) used when uplifting. */
  bandPercents?: number[];
}

export interface MarginStep {
  threshold: number;
  marginPct: number;
}

export interface ProfitAmounts {
  getMinSalesPrice(
    percentOfBase: number,
    costSales: CostSalesPrice | null,
    extra: number,
  ): number;
}

export interface MarginStepArray {
  getMarginValue(input: number): number;
}

export function createProfitAmounts(
  settings: ProfitSettings = {
    useBandUplift: false,
    bands: [0, 0, 0, 0, 0],
  },
  /** Optional fill when costSales is null — fail → +Infinity */
  fillHelper?: () => CostSalesPrice | null,
): ProfitAmounts {
  return {
    getMinSalesPrice(percentOfBase, costSales, extra) {
      let base = costSales;
      if (!base) {
        base = fillHelper?.() ?? null;
        if (!base) return Number.POSITIVE_INFINITY;
      }
      void extra;
      let sales = base.sales + (percentOfBase / 100) * base.sales;

      if (settings.useBandUplift && settings.bands.length) {
        const ref = settings.bands[0] ?? sales;
        if (Math.abs(ref - sales) > 0.002) {
          const n = Math.min(5, settings.bands.length);
          for (let i = 0; i < n; i++) {
            const band = settings.bands[i]!;
            const pct = settings.bandPercents?.[i] ?? 100;
            // Analogy: bandValue/ref * sales * pct/100 + sales
            const factor = ref !== 0 ? band / ref : 0;
            sales = sales + (factor * sales * pct) / 100;
          }
        }
      }
      return sales;
    },
  };
}

export function createMarginStepArray(steps: MarginStep[] = []): MarginStepArray {
  return {
    getMarginValue(input) {
      if (!steps.length || input < 0 || Number.isNaN(input)) return 0;
      const sorted = [...steps].sort((a, b) => a.threshold - b.threshold);
      let chosen = sorted[0]!.marginPct;
      for (const step of sorted) {
        if (input >= step.threshold) chosen = step.marginPct;
      }
      return Number.isNaN(chosen) ? 0 : chosen;
    },
  };
}

/** Free-function wrappers used by offer helpers / indexes. */
export function getMinSalesPrice(
  percentOfBase: number,
  costSales: CostSalesPrice | null,
  extra: number,
  settings?: ProfitSettings,
): number {
  return createProfitAmounts(settings).getMinSalesPrice(
    percentOfBase,
    costSales,
    extra,
  );
}

export function getMarginValue(steps: MarginStep[], amount: number): number {
  return createMarginStepArray(steps).getMarginValue(amount);
}
