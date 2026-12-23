const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id from the page address, or undefined when it is missing or malformed. */
export const uuidParam = (value: unknown): string | undefined =>
  typeof value === "string" && UUID.test(value) ? value : undefined;
