import { isScreenIdentity } from "./screen-identity";

export const PREMIUM_SEATS = 50;

// Each connected person may also have one authorized Android screen identity.
export function mediaConnectionLimit(seats: number): number {
  return seats === PREMIUM_SEATS ? seats * 2 : seats;
}

export function humanIdentities(connected: ReadonlyArray<{ identity: string }>): string[] {
  return connected.filter(p => !isScreenIdentity(p.identity)).map(p => p.identity);
}

export function seatsNeeded(connected: string[], reservations: string[], host: string, applicant: string): number {
  return new Set([...connected, ...reservations, host, applicant]).size;
}
