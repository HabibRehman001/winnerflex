/** Opaque document / project identifiers — original, not vendor GUID layout. */
export type EntityId = string & { readonly __brand: "EntityId" };

export function createEntityId(raw?: string): EntityId {
  return (raw ?? crypto.randomUUID()) as EntityId;
}
