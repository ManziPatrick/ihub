import { gql } from "@apollo/client";

/**
 * IP geolocation, corrected with the browser's real timezone. IP lookups on
 * Rwandan mobile networks often resolve to Nairobi; the timezone (Africa/Kigali)
 * is a stronger signal, so the backend trusts it when the two disagree.
 */
export const GET_MY_IP_GEOLOCATION_TZ = gql`
  query GetMyIpGeolocationTz($timezone: String) {
    getMyIpGeolocation(timezone: $timezone) {
      latitude
      longitude
      city
      country
    }
  }
`;

export function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
