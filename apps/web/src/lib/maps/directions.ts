/**
 * Google Maps directions URL to a venue; works without an API key and opens the app on phones.
 * @param latitude venue latitude (`venue.location.coordinates[1]`)
 * @param longitude venue longitude (`venue.location.coordinates[0]`)
 */
export function directionsUrl(latitude: number, longitude: number): string {
  const query = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` });
  return `https://www.google.com/maps/dir/?${query}`;
}
