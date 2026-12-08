/**
 * Local entitlement / feature-flag matrix for CadShell.
 *
 * Honesty: this is NOT a Flex / Sentinel / Cyncly license server.
 * Flags persist in localStorage and only gate local UI affordances.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

export const FEATURE_FLAGS_STORAGE_KEY = "studiocad.feature-flags.v1";

export const LOCAL_ENTITLEMENT_HONESTY =
  "Local feature-flag matrix only — not a Flex license server, Sentinel, or Cyncly entitlement.";

export type EntitlementTier = "starter" | "premium" | "ultimate" | "custom";

export type FeatureFlagId =
  | "vr"
  | "showcase"
  | "preview360"
  | "cloud"
  | "cnc"
  | "ifc"
  | "dxf"
  | "gltfExport"
  | "dashboard"
  | "offer"
  | "ordering"
  | "crm"
  | "survey"
  | "photoreal";

export type FeatureFlagDef = {
  id: FeatureFlagId;
  label: string;
  description: string;
  /** Marketing tier where this flag first appears in the comparison matrix. */
  minTier: Exclude<EntitlementTier, "custom">;
};

export const FEATURE_FLAG_DEFS: readonly FeatureFlagDef[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Window → Dashboard KPI panel",
    minTier: "starter",
  },
  {
    id: "offer",
    label: "Offer",
    description: "Offer / quote document panel",
    minTier: "starter",
  },
  {
    id: "dxf",
    label: "DXF plan import/export",
    description:
      "Design → Import DXF (lite walls/underlay) + Export → DXF (plan R12) — not DWG/full ACAD",
    minTier: "starter",
  },
  {
    id: "gltfExport",
    label: "glTF export",
    description: "Design → Export → glTF / GLB",
    minTier: "starter",
  },
  {
    id: "ordering",
    label: "Ordering",
    description: "Ordering panel + supplier CSV pack",
    minTier: "premium",
  },
  {
    id: "crm",
    label: "CRM / project board",
    description: "Contacts, local Kanban, trash",
    minTier: "premium",
  },
  {
    id: "survey",
    label: "Room Survey",
    description: "Survey checklist + photo stubs",
    minTier: "premium",
  },
  {
    id: "cnc",
    label: "CNC cut list",
    description: "Design → Export → CNC cut list CSV / nest preview",
    minTier: "premium",
  },
  {
    id: "showcase",
    label: "Showcase orbit",
    description: "Perspective / Additional → Showcase orbit path",
    minTier: "premium",
  },
  {
    id: "preview360",
    label: "360° preview",
    description: "Perspective 360° capture flag",
    minTier: "premium",
  },
  {
    id: "vr",
    label: "VR walkthrough",
    description: "Perspective → VRMode (browser WASD; not WebXR headset)",
    minTier: "ultimate",
  },
  {
    id: "cloud",
    label: "CloudServices",
    description: "LocalStorage cloud-slot stub (no network)",
    minTier: "ultimate",
  },
  {
    id: "ifc",
    label: "IFC lite export",
    description: "Design → Export → IFC lite subset",
    minTier: "ultimate",
  },
  {
    id: "photoreal",
    label: "Photoreal render",
    description:
      "Named presets + local WebGL PNG queue (not Cycles / Red workers)",
    minTier: "ultimate",
  },
] as const;

export const FEATURE_FLAG_IDS: readonly FeatureFlagId[] = FEATURE_FLAG_DEFS.map(
  (d) => d.id,
);

export const FEATURE_FLAG_LABELS: Record<FeatureFlagId, string> =
  Object.fromEntries(
    FEATURE_FLAG_DEFS.map((d) => [d.id, d.label]),
  ) as Record<FeatureFlagId, string>;

export const ENTITLEMENT_TIER_LABELS: Record<EntitlementTier, string> = {
  starter: "Starter",
  premium: "Premium",
  ultimate: "Ultimate",
  custom: "Custom (local)",
};

const TIER_ORDER: Record<Exclude<EntitlementTier, "custom">, number> = {
  starter: 0,
  premium: 1,
  ultimate: 2,
};

/** Honest Starter / Premium / Ultimate comparison matrix (local labels only). */
export function flagsForTier(
  tier: Exclude<EntitlementTier, "custom">,
): Record<FeatureFlagId, boolean> {
  const rank = TIER_ORDER[tier];
  const out = {} as Record<FeatureFlagId, boolean>;
  for (const def of FEATURE_FLAG_DEFS) {
    out[def.id] = TIER_ORDER[def.minTier] <= rank;
  }
  return out;
}

export function featureDeniedMessage(id: FeatureFlagId): string {
  const label = FEATURE_FLAG_LABELS[id] ?? id;
  return `${label} is off in the local entitlement matrix (not a Flex / Sentinel license). Enable it under Window → Settings → Feature flags.`;
}

/** In-app coverage honesty summary (mirrors FEATURE_COVERAGE_AUDIT §18 Post-W12). */
export const COVERAGE_HONESTY_SUMMARY = {
  title: "CadShell feature coverage (honest)",
  wave: "Post-Wave 12 audit",
  masterRows: 287,
  meaningfulPct: 79,
  weightedPct: 34,
  remainingPct: 21,
  bullets: [
    "Meaningfully present ≈ 79% of 287 master rows; weighted depth ≈ 34%.",
    "~21% remain stub or missing — not near product-complete vs Winner Flex.",
    "Local panels + exports are thin PARTIAL chrome, not manufacturer BTR, Cycles, EANCOM, or multi-tenant admin.",
    "CloudServices is localStorage only; VR is browser walkthrough, not WebXR headset.",
    "This matrix gates CadShell UI locally — it does not unlock a real Flex license.",
  ],
  auditPath: "FEATURE_COVERAGE_AUDIT.md §18 Post-Wave-12",
} as const;

export type FeatureFlagsState = {
  tier: EntitlementTier;
  flags: Record<FeatureFlagId, boolean>;
  /** Settings / entitlement dialog open. */
  settingsOpen: boolean;
  /** Help → coverage honesty dialog open. */
  helpCoverageOpen: boolean;

  setTier: (tier: Exclude<EntitlementTier, "custom">) => void;
  setFlag: (id: FeatureFlagId, enabled: boolean) => void;
  setAllFlags: (enabled: boolean) => void;
  resetToUltimate: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  openHelpCoverage: () => void;
  closeHelpCoverage: () => void;
  isEnabled: (id: FeatureFlagId) => boolean;
};

function allOn(): Record<FeatureFlagId, boolean> {
  return flagsForTier("ultimate");
}

function normalizeFlags(
  raw: Partial<Record<FeatureFlagId, boolean>> | undefined,
): Record<FeatureFlagId, boolean> {
  const base = allOn();
  if (!raw || typeof raw !== "object") return base;
  for (const id of FEATURE_FLAG_IDS) {
    if (typeof raw[id] === "boolean") base[id] = raw[id]!;
  }
  return base;
}

function inferTier(flags: Record<FeatureFlagId, boolean>): EntitlementTier {
  for (const tier of ["starter", "premium", "ultimate"] as const) {
    const preset = flagsForTier(tier);
    if (FEATURE_FLAG_IDS.every((id) => preset[id] === flags[id])) return tier;
  }
  return "custom";
}

export const useFeatureFlagsStore = create<FeatureFlagsState>()(
  persist(
    (set, get) => ({
      tier: "ultimate",
      flags: allOn(),
      settingsOpen: false,
      helpCoverageOpen: false,

      setTier: (tier) => {
        set({ tier, flags: flagsForTier(tier) });
      },

      setFlag: (id, enabled) => {
        const flags = { ...get().flags, [id]: enabled };
        set({ flags, tier: inferTier(flags) });
      },

      setAllFlags: (enabled) => {
        const flags = {} as Record<FeatureFlagId, boolean>;
        for (const id of FEATURE_FLAG_IDS) flags[id] = enabled;
        set({ flags, tier: inferTier(flags) });
      },

      resetToUltimate: () => {
        set({ tier: "ultimate", flags: allOn() });
      },

      openSettings: () => set({ settingsOpen: true }),
      closeSettings: () => set({ settingsOpen: false }),
      openHelpCoverage: () => set({ helpCoverageOpen: true }),
      closeHelpCoverage: () => set({ helpCoverageOpen: false }),

      isEnabled: (id) => get().flags[id] !== false,
    }),
    {
      name: FEATURE_FLAGS_STORAGE_KEY,
      partialize: (s) => ({
        tier: s.tier,
        flags: s.flags,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<
          Pick<FeatureFlagsState, "tier" | "flags">
        >;
        const flags = normalizeFlags(p.flags);
        const tier =
          p.tier === "starter" ||
          p.tier === "premium" ||
          p.tier === "ultimate" ||
          p.tier === "custom"
            ? p.tier
            : inferTier(flags);
        return {
          ...current,
          flags,
          tier,
          settingsOpen: false,
          helpCoverageOpen: false,
        };
      },
    },
  ),
);

/** Sync read for non-React call sites (menus, export handlers). */
export function isFeatureEnabled(id: FeatureFlagId): boolean {
  return useFeatureFlagsStore.getState().isEnabled(id);
}

/**
 * If the flag is off, return a denial message; otherwise null.
 * Callers should toast the message and skip the gated action.
 */
export function denyUnlessFeature(id: FeatureFlagId): string | null {
  return isFeatureEnabled(id) ? null : featureDeniedMessage(id);
}
