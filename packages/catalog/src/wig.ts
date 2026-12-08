/**
 * Winner `.wig` catalogue media awareness (stub).
 *
 * Spec: docs/specs/wig-catalog-notes.md
 * Detail: iso_re_artifacts/full_extract/WIG_FORMAT_NOTES.md
 *
 * A `.wig` is a ZIP (usually one member). Picture payloads are proprietary
 * (`DE B9 9D 81`), not JPEG — do not hand to an image decoder as-is.
 * No CIC / classification-rules handling here.
 */

/** ZIP local-file magic `PK\x03\x04`. */
export const WIG_ZIP_LOCAL_MAGIC = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);

/**
 * Fixed prefix of inflated `JPG`/`jpg` member payloads (not JFIF).
 * Hex: DE B9 9D 81
 */
export const WIG_PICTURE_PAYLOAD_MAGIC = new Uint8Array([0xde, 0xb9, 0x9d, 0x81]);

export type WigMemberRole = "picture" | "use_codes" | "thumbs_db" | "unknown";

export type WigContainerInspect = {
  isZipLocal: boolean;
  /** First local-header member name when parseable; else null. */
  memberName: string | null;
  memberRole: WigMemberRole;
  compressionMethod: number | null;
  compressedSize: number | null;
  uncompressedSize: number | null;
};

export type WigPayloadKind =
  | "proprietary_picture"
  | "not_jpeg_safe"
  | "unknown";

function startsWith(buf: Uint8Array, magic: Uint8Array): boolean {
  if (buf.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (buf[i] !== magic[i]) return false;
  }
  return true;
}

function readU16LE(buf: Uint8Array, offset: number): number {
  return buf[offset]! | (buf[offset + 1]! << 8);
}

function readU32LE(buf: Uint8Array, offset: number): number {
  return (
    (buf[offset]! |
      (buf[offset + 1]! << 8) |
      (buf[offset + 2]! << 16) |
      (buf[offset + 3]! << 24)) >>>
    0
  );
}

/** True if bytes begin with a ZIP local file header. */
export function looksLikeWigContainer(bytes: Uint8Array): boolean {
  return startsWith(bytes, WIG_ZIP_LOCAL_MAGIC);
}

/** True if inflated member bytes carry the Winner picture magic. */
export function looksLikeWigPicturePayload(bytes: Uint8Array): boolean {
  return startsWith(bytes, WIG_PICTURE_PAYLOAD_MAGIC);
}

/** Map ZIP member name → catalogue role (case-insensitive for JPG). */
export function classifyWigMemberName(name: string): WigMemberRole {
  const n = name.replace(/^.*[/\\]/, "").trim();
  const upper = n.toUpperCase();
  if (upper === "JPG" || upper === "JPEG") return "picture";
  if (n === "txt" || n.toLowerCase() === "txt") return "use_codes";
  if (n === "db" || n.toLowerCase() === "db") return "thumbs_db";
  return "unknown";
}

/**
 * Lightweight header inspect — reads first ZIP local header only.
 * Does **not** inflate the payload (no ZIP dependency in this stub).
 */
export function inspectWigContainer(bytes: Uint8Array): WigContainerInspect {
  if (!looksLikeWigContainer(bytes) || bytes.length < 30) {
    return {
      isZipLocal: false,
      memberName: null,
      memberRole: "unknown",
      compressionMethod: null,
      compressedSize: null,
      uncompressedSize: null,
    };
  }

  const compressionMethod = readU16LE(bytes, 8);
  const compressedSize = readU32LE(bytes, 18);
  const uncompressedSize = readU32LE(bytes, 22);
  const nameLen = readU16LE(bytes, 26);
  const extraLen = readU16LE(bytes, 28);
  const nameStart = 30;
  const nameEnd = nameStart + nameLen;

  let memberName: string | null = null;
  if (nameEnd + extraLen <= bytes.length && nameLen > 0) {
    memberName = new TextDecoder("utf-8", { fatal: false }).decode(
      bytes.subarray(nameStart, nameEnd),
    );
  }

  return {
    isZipLocal: true,
    memberName,
    memberRole: memberName ? classifyWigMemberName(memberName) : "unknown",
    compressionMethod,
    compressedSize,
    uncompressedSize,
  };
}

/**
 * Classify an **already inflated** member payload.
 * JPEG SOI (`FF D8 FF`) is explicitly rejected as “safe to decode as JPEG”.
 */
export function classifyWigPayload(bytes: Uint8Array): WigPayloadKind {
  if (looksLikeWigPicturePayload(bytes)) return "proprietary_picture";
  // Standard JPEG SOI — still treat as not-safe for Winner demos (unexpected).
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "not_jpeg_safe";
  }
  return "unknown";
}

/**
 * Convenience: container looks like `.wig` ZIP **and** (if caller already
 * inflated a picture member) payload carries proprietary magic.
 */
export function summarizeWigAwareness(input: {
  containerBytes?: Uint8Array;
  inflatedMemberBytes?: Uint8Array;
}): {
  container: WigContainerInspect | null;
  payloadKind: WigPayloadKind | null;
  /** Guidance for clean-room UI / storage. */
  guidance: string;
} {
  const container = input.containerBytes
    ? inspectWigContainer(input.containerBytes)
    : null;
  const payloadKind = input.inflatedMemberBytes
    ? classifyWigPayload(input.inflatedMemberBytes)
    : null;

  let guidance =
    "Treat .wig as ZIP-of-one; keep opaque member bytes until a proprietary decoder exists.";
  if (payloadKind === "proprietary_picture") {
    guidance =
      "Picture member uses magic DE B9 9D 81 — do not pass to a JPEG/PNG decoder.";
  } else if (container?.isZipLocal && container.memberRole === "picture") {
    guidance =
      "ZIP member is labeled JPG/jpg; inflate then check WIG_PICTURE_PAYLOAD_MAGIC before any image decode.";
  }

  return { container, payloadKind, guidance };
}
