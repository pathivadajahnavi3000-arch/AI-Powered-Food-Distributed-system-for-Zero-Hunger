export interface VizagLocality {
  name: string;
  zone: 'Central Vizag' | 'Coastal Corridor' | 'North Vizag' | 'South & Industrial' | 'West Corridor';
  pinPrefix: string;
}

export const VIZAG_MAP_CENTER = { lat: 17.6868, lng: 83.2185 };

export const VIZAG_BOUNDS = {
  minLat: 17.50,
  maxLat: 17.98,
  minLng: 83.00,
  maxLng: 83.52,
};

export const VIZAG_LOCALITIES: VizagLocality[] = [
  { name: 'MVP Colony', zone: 'Coastal Corridor', pinPrefix: '530017' },
  { name: 'Dwaraka Nagar', zone: 'Central Vizag', pinPrefix: '530016' },
  { name: 'Maddilapalem', zone: 'Central Vizag', pinPrefix: '530013' },
  { name: 'Seethammadhara', zone: 'Central Vizag', pinPrefix: '530013' },
  { name: 'Siripuram', zone: 'Coastal Corridor', pinPrefix: '530003' },
  { name: 'Beach Road / RK Beach', zone: 'Coastal Corridor', pinPrefix: '530002' },
  { name: 'Jagadamba Junction', zone: 'Central Vizag', pinPrefix: '530002' },
  { name: 'Gajuwaka', zone: 'South & Industrial', pinPrefix: '530026' },
  { name: 'NAD Kotha Road', zone: 'West Corridor', pinPrefix: '530009' },
  { name: 'Madhurawada', zone: 'North Vizag', pinPrefix: '530048' },
  { name: 'Rushikonda', zone: 'North Vizag', pinPrefix: '530045' },
  { name: 'Bheemili', zone: 'North Vizag', pinPrefix: '531163' },
  { name: 'Pendurthi', zone: 'West Corridor', pinPrefix: '531173' },
  { name: 'Simhachalam', zone: 'West Corridor', pinPrefix: '530028' },
  { name: 'Gopalapatnam', zone: 'West Corridor', pinPrefix: '530027' },
  { name: 'Akkayyapalem', zone: 'Central Vizag', pinPrefix: '530016' },
  { name: 'Waltair Uplands', zone: 'Coastal Corridor', pinPrefix: '530003' },
  { name: 'Kancharapalem', zone: 'Central Vizag', pinPrefix: '530008' },
  { name: 'Kurmannapalem', zone: 'South & Industrial', pinPrefix: '530046' },
  { name: 'Scindia / Malkapuram', zone: 'South & Industrial', pinPrefix: '530011' },
  { name: 'Lawsons Bay Colony', zone: 'Coastal Corridor', pinPrefix: '530017' },
  { name: 'Pedawaltair', zone: 'Coastal Corridor', pinPrefix: '530017' },
  { name: 'Suryabagh', zone: 'Central Vizag', pinPrefix: '530020' },
  { name: 'Ukkunagaram (Steel Plant)', zone: 'South & Industrial', pinPrefix: '530032' },
  { name: 'Anakapalle (Vizag Metro)', zone: 'South & Industrial', pinPrefix: '531001' },
];

export function isValidVizagLocality(locality: string): boolean {
  return VIZAG_LOCALITIES.some((item) => item.name.toLowerCase() === locality.trim().toLowerCase());
}

export function isWithinVizagBounds(lat: number, lng: number): boolean {
  return (
    lat >= VIZAG_BOUNDS.minLat &&
    lat <= VIZAG_BOUNDS.maxLat &&
    lng >= VIZAG_BOUNDS.minLng &&
    lng <= VIZAG_BOUNDS.maxLng
  );
}

export function isVizagAddressText(text: string): boolean {
  const normalized = text.toLowerCase();
  return (
    normalized.includes('visakhapatnam') ||
    normalized.includes('vizag') ||
    normalized.includes('anakapalle') ||
    normalized.includes('bheemunipatnam') ||
    normalized.includes('bheemili') ||
    VIZAG_LOCALITIES.some((loc) => normalized.includes(loc.name.toLowerCase().split(' / ')[0]))
  );
}

export function calculateHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function getLocalityZone(locality: string): string {
  return VIZAG_LOCALITIES.find((l) => l.name === locality)?.zone ?? 'Visakhapatnam';
}

export function describeProximity(
  a: { locality: string; locationSource: string; verifiedLat?: number; verifiedLng?: number },
  b: { locality: string; locationSource: string; verifiedLat?: number; verifiedLng?: number }
): { sortKey: number; label: string } {
  if (
    a.locationSource === 'google_places_verified' &&
    b.locationSource === 'google_places_verified' &&
    typeof a.verifiedLat === 'number' &&
    typeof a.verifiedLng === 'number' &&
    typeof b.verifiedLat === 'number' &&
    typeof b.verifiedLng === 'number'
  ) {
    const km = calculateHaversineKm(a.verifiedLat, a.verifiedLng, b.verifiedLat, b.verifiedLng);
    return { sortKey: km, label: `${km.toFixed(1)} km (Map Verified)` };
  }

  if (a.locality === b.locality) {
    return { sortKey: 0.5, label: `Same locality (${a.locality})` };
  }
  if (getLocalityZone(a.locality) === getLocalityZone(b.locality)) {
    return { sortKey: 4, label: `Same zone (${getLocalityZone(a.locality)})` };
  }
  return { sortKey: 12, label: `Vizag (${b.locality})` };
}
