import React, { useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { MapPin, CheckCircle2 } from 'lucide-react';
import { VIZAG_MAP_CENTER } from '../data/vizagLocalities';
import { DonationRecord, NgoProfile } from '../types';

export interface MapMarkerItem {
  id: string;
  title: string;
  subtitle: string;
  locality: string;
  kind: 'donation' | 'ngo';
  lat: number;
  lng: number;
}

const MarkerWithWindow: React.FC<{ item: MapMarkerItem }> = ({ item }) => {
  const [open, setOpen] = useState(false);
  const [markerRef, marker] = useAdvancedMarkerRef();

  const isDonation = item.kind === 'donation';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: item.lat, lng: item.lng }}
        onClick={() => setOpen(true)}
        title={item.title}
      >
        <Pin
          background={isDonation ? '#EA580C' : '#15803D'}
          borderColor={isDonation ? '#9A3412' : '#14532D'}
          glyphColor="#FFFFFF"
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)} maxWidth={240}>
          <div className="p-1 text-slate-900">
            <p className="text-xs font-semibold text-emerald-800">
              {isDonation ? 'Surplus Food' : 'Verified NGO'} · {item.locality}
            </p>
            <p className="text-sm font-bold mt-0.5">{item.title}</p>
            <p className="text-xs text-slate-600 mt-1">{item.subtitle}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface Props {
  donations: DonationRecord[];
  ngos?: NgoProfile[];
  hasMapsApiKey: boolean;
  heightClass?: string;
}

export const VizagMap: React.FC<Props> = ({
  donations,
  ngos = [],
  hasMapsApiKey,
  heightClass = 'h-80',
}) => {
  // Only plot records with genuine verified Google Maps coordinates (never mock coordinates)
  const verifiedMarkers: MapMarkerItem[] = [
    ...donations
      .filter(
        (d) =>
          d.locationSource === 'google_places_verified' &&
          typeof d.verifiedLat === 'number' &&
          typeof d.verifiedLng === 'number'
      )
      .map((d) => ({
        id: d.donationId,
        title: d.foodName,
        subtitle: `${d.servings} servings · ${d.status} · ${d.donorName}`,
        locality: d.locality,
        kind: 'donation' as const,
        lat: d.verifiedLat as number,
        lng: d.verifiedLng as number,
      })),
    ...ngos
      .filter(
        (n) =>
          n.verificationStatus === 'verified' &&
          n.locationSource === 'google_places_verified' &&
          typeof n.verifiedLat === 'number' &&
          typeof n.verifiedLng === 'number'
      )
      .map((n) => ({
        id: n.uid,
        title: n.organizationName,
        subtitle: `Verified NGO · Capacity ${n.capacityMealsPerDay}/day`,
        locality: n.locality,
        kind: 'ngo' as const,
        lat: n.verifiedLat as number,
        lng: n.verifiedLng as number,
      })),
  ];

  const manualListingsCount = donations.filter((d) => d.locationSource !== 'google_places_verified').length;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Visakhapatnam Live Rescue Map
          </h3>
          <p className="text-xs text-slate-500">
            Only Google Maps verified coordinates are pinned ({verifiedMarkers.length} verified pins ·{' '}
            {manualListingsCount} manual-address listings)
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-600 inline-block" />
            Surplus Food
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 inline-block" />
            Verified NGO
          </span>
        </div>
      </div>

      {hasMapsApiKey ? (
        <div className={`w-full ${heightClass}`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={VIZAG_MAP_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            {verifiedMarkers.map((item) => (
              <MarkerWithWindow key={item.id} item={item} />
            ))}
          </GoogleMap>
        </div>
      ) : (
        <div className="p-6 text-center bg-slate-50">
          <MapPin className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">
            Visakhapatnam Locality Coverage Active
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Configure <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> to render interactive street pins. Manual locality entries remain fully functional without fabricated coordinates.
          </p>
        </div>
      )}

      {verifiedMarkers.length === 0 && hasMapsApiKey && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            Map centered on Visakhapatnam. Pins appear automatically as donors and NGOs verify addresses via Google Places.
          </span>
        </div>
      )}
    </div>
  );
};
