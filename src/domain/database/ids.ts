/** A 24-hex ObjectId string. Guards every URL param before it reaches a filter, so a malformed id is a `null` result, never a CastError. */
export function isObjectId(value: string) {
  return /^[a-f\d]{24}$/i.test(value);
}
