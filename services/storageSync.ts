/** A queued storage event may already have been superseded by a newer tab write. */
export function currentStorageEvent(value: string | null, current: string | null) {
  return value !== null && value === current;
}
/** Applying a remote snapshot must never echo it back over a newer snapshot. */
export function shouldWriteDataset(value: string, current: string | null, received?: string) {
  return value !== current && value !== received;
}
