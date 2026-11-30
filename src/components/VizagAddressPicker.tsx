import React, { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { CheckCircle2, MapPin, Search, AlertCircle } from 'lucide-react';
import {
  VIZAG_BOUNDS,
  VIZAG_LOCALITIES,
  isWithinVizagBounds,
  isVizagAddressText,
} from '../data/vizagLocalities';
import { LocationSource } from '../types';

export interface VizagLocationValue {
  locality: string;
  address: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
}

interface Props {
  value: VizagLocationValue;
  onChange: (next: VizagLocationValue) => void;
  hasMapsApiKey: boolean;
  labelPrefix?: string;
}

interface PlacePrediction {
  text: { text: string };
  toPlace: () => {
    id?: string;
    displayName?: string;
    formattedAddress?: string;
    location?: { lat: () => number; lng: () => number };
    fetchFields: (opts: { fields: string[] }) => Promise<void>;
  };
}

interface AutocompleteSuggestionItem {
  placePrediction?: PlacePrediction;
}

interface PlacesLibrarySubset {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (req: {
      input: string;
      sessionToken: unknown;
      includedRegionCodes: string[];
      locationRestriction: {
        south: number;
        west: number;
        north: number;
        east: number;
      };
    }) => Promise<{ suggestions?: AutocompleteSuggestionItem[] }>;
  };
}

export const VizagAddressPicker: React.FC<Props> = ({
  value,
  onChange,
  hasMapsApiKey,
  labelPrefix = 'Pickup',
}) => {
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibrarySubset | null;
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const sessionTokenRef = useRef<unknown>(null);

  useEffect(() => {
    if (!placesLib || !hasMapsApiKey) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsSearching(true);
        setPlaceError(null);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request = {
          input: `${trimmed}, Visakhapatnam, Andhra Pradesh`,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['in'],
          locationRestriction: {
            south: VIZAG_BOUNDS.minLat,
            west: VIZAG_BOUNDS.minLng,
            north: VIZAG_BOUNDS.maxLat,
            east: VIZAG_BOUNDS.maxLng,
          },
        };
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        setSuggestions(res.suggestions || []);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlaceError('Unable to fetch map suggestions right now. You can still select a Visakhapatnam locality manually.');
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [placesLib, hasMapsApiKey, searchQuery]);

  const handleSelectSuggestion = async (suggestion: AutocompleteSuggestionItem) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setPlaceError(null);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
      });

      const lat = place.location?.lat();
      const lng = place.location?.lng();
      const formatted = place.formattedAddress || suggestion.placePrediction.text.text;

      if (typeof lat !== 'number' || typeof lng !== 'number' || !isWithinVizagBounds(lat, lng)) {
        setPlaceError(
          'Selected place is outside Visakhapatnam, Andhra Pradesh. This platform strictly restricts locations to Visakhapatnam.'
        );
        return;
      }

      if (!isVizagAddressText(formatted)) {
        setPlaceError(
          'Address must be located within Visakhapatnam, Andhra Pradesh.'
        );
        return;
      }

      // Match best locality if mentioned in formatted address
      const matchedLocality =
        VIZAG_LOCALITIES.find((l) =>
          formatted.toLowerCase().includes(l.name.toLowerCase().split(' / ')[0])
        )?.name || value.locality;

      onChange({
        locality: matchedLocality,
        address: formatted.slice(0, 240),
        locationSource: 'google_places_verified',
        placeId: place.id || undefined,
        verifiedLat: lat,
        verifiedLng: lng,
      });

      setSearchQuery('');
      setSuggestions([]);
      sessionTokenRef.current = null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setPlaceError('Could not verify selected map place. Please enter your Visakhapatnam address manually.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Visakhapatnam Locality *
          </label>
          <select
            value={value.locality}
            onChange={(e) =>
              onChange({
                ...value,
                locality: e.target.value,
                // If locality manually changed away from verified place, revert to manual_locality so coordinates are never spoofed
                locationSource: 'manual_locality',
                placeId: undefined,
                verifiedLat: undefined,
                verifiedLng: undefined,
              })
            }
            required
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Select Visakhapatnam area...</option>
            {VIZAG_LOCALITIES.map((loc) => (
              <option key={loc.name} value={loc.name}>
                {loc.name} ({loc.zone})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            City & State (Locked)
          </label>
          <input
            type="text"
            value="Visakhapatnam, Andhra Pradesh, India"
            disabled
            className="w-full px-3 py-2 text-sm bg-slate-100 text-slate-600 border border-slate-200 rounded-lg cursor-not-allowed"
          />
        </div>
      </div>

      {hasMapsApiKey && (
        <div className="relative">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Verify Address via Google Maps (Visakhapatnam Only)
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search street, landmark, or building in Visakhapatnam..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          {isSearching && (
            <p className="text-xs text-slate-500 mt-1">Searching Visakhapatnam places...</p>
          )}
          {suggestions.length > 0 && (
            <ul className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
              {suggestions.map((s, idx) => (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => void handleSelectSuggestion(s)}
                    className="w-full text-left px-3 py-2.5 text-sm hover:bg-emerald-50 text-slate-800 flex items-start gap-2"
                  >
                    <MapPin className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{s.placePrediction?.text.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {placeError && (
        <div className="flex items-start gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{placeError}</span>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          {labelPrefix} Street Address / Landmark in Visakhapatnam *
        </label>
        <input
          type="text"
          value={value.address}
          onChange={(e) =>
            onChange({
              ...value,
              address: e.target.value,
              locationSource: 'manual_locality',
              placeId: undefined,
              verifiedLat: undefined,
              verifiedLng: undefined,
            })
          }
          placeholder="e.g., Plot 14, Sector 3, MVP Colony, Visakhapatnam"
          required
          maxLength={240}
          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      <div className="flex items-center justify-between text-xs pt-1">
        {value.locationSource === 'google_places_verified' ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified via Google Maps ({value.verifiedLat?.toFixed(4)}, {value.verifiedLng?.toFixed(4)})
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <MapPin className="w-3.5 h-3.5" />
            Manual Address (Locality anchor only — not GPS-verified)
          </span>
        )}
      </div>
    </div>
  );
};
