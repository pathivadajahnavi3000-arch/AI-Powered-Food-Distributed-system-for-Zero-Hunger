import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { updateUserProfileData } from '../services/foodBridgeService';
import {
  EventOrganizerProfile,
  FOOD_CATEGORIES,
  IndividualDonorProfile,
  NgoProfile,
  RestaurantProfile,
  UserProfile,
} from '../types';
import { VizagAddressPicker, VizagLocationValue } from './VizagAddressPicker';

interface Props {
  user: UserProfile;
  roleProfile:
    | RestaurantProfile
    | NgoProfile
    | IndividualDonorProfile
    | EventOrganizerProfile
    | null;
  hasMapsApiKey: boolean;
}

export const ProfileSettingsPanel: React.FC<Props> = ({
  user,
  roleProfile,
  hasMapsApiKey,
}) => {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [location, setLocation] = useState<VizagLocationValue>({
    locality: user.locality,
    address: user.address,
    locationSource: user.locationSource,
    placeId: user.placeId,
    verifiedLat: user.verifiedLat,
    verifiedLng: user.verifiedLng,
  });

  // Role-specific fields
  const rest = user.role === 'restaurant' ? (roleProfile as RestaurantProfile | null) : null;
  const ngo = user.role === 'ngo' ? (roleProfile as NgoProfile | null) : null;
  const ind = user.role === 'individual_donor' ? (roleProfile as IndividualDonorProfile | null) : null;
  const org = user.role === 'event_organizer' ? (roleProfile as EventOrganizerProfile | null) : null;

  const [businessName, setBusinessName] = useState(rest?.businessName ?? '');
  const [cuisineType, setCuisineType] = useState(rest?.cuisineType ?? '');
  const [fssaiNumber, setFssaiNumber] = useState(rest?.fssaiNumber ?? '');
  const [operatingHours, setOperatingHours] = useState(rest?.operatingHours ?? '');

  const [orgName, setOrgName] = useState(ngo?.organizationName ?? org?.organizationName ?? '');
  const [regNumber, setRegNumber] = useState(ngo?.registrationNumber ?? '');
  const [capacity, setCapacity] = useState(ngo?.capacityMealsPerDay ?? 100);
  const [vehicleAvailable, setVehicleAvailable] = useState(ngo?.vehicleAvailable ?? false);
  const [acceptedCategories, setAcceptedCategories] = useState<string[]>(
    ngo?.acceptedCategories ?? ['Cooked Meals', 'Vegetarian']
  );

  const [pickupWindow, setPickupWindow] = useState(ind?.preferredPickupWindow ?? 'Flexible');
  const [eventTypes, setEventTypes] = useState(org?.eventTypes ?? '');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      let extraRoleFields: Record<string, unknown> = {};
      if (user.role === 'restaurant') {
        extraRoleFields = {
          businessName: businessName.trim() || name.trim(),
          cuisineType: cuisineType.trim() || 'Multi-Cuisine',
          fssaiNumber: fssaiNumber.trim(),
          operatingHours: operatingHours.trim(),
        };
      } else if (user.role === 'ngo') {
        extraRoleFields = {
          organizationName: orgName.trim() || name.trim(),
          registrationNumber: regNumber.trim() || 'REG-PENDING',
          capacityMealsPerDay: Math.max(1, Number(capacity) || 100),
          vehicleAvailable,
          acceptedCategories: acceptedCategories.length > 0 ? acceptedCategories : ['Cooked Meals'],
        };
      } else if (user.role === 'individual_donor') {
        extraRoleFields = {
          preferredPickupWindow: pickupWindow.trim() || 'Flexible',
        };
      } else if (user.role === 'event_organizer') {
        extraRoleFields = {
          organizationName: orgName.trim() || name.trim(),
          eventTypes: eventTypes.trim(),
        };
      }

      await updateUserProfileData(user, {
        name,
        phone,
        locality: location.locality,
        address: location.address,
        locationSource: location.locationSource,
        placeId: location.placeId,
        verifiedLat: location.verifiedLat,
        verifiedLng: location.verifiedLng,
        extraRoleFields,
      });
      setSavedMsg('Profile and Visakhapatnam location saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
      <div>
        <h3 className="text-base font-semibold text-slate-900">Account & Visakhapatnam Location Profile</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Registered Email: {user.email} · Account Status: {user.accountStatus}
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {savedMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={120}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number *</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            minLength={8}
            maxLength={20}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono-num"
          />
        </div>
      </div>

      {user.role === 'restaurant' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Restaurant Name *</label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cuisine Type</label>
            <input
              type="text"
              value={cuisineType}
              onChange={(e) => setCuisineType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">FSSAI License No.</label>
            <input
              type="text"
              value={fssaiNumber}
              onChange={(e) => setFssaiNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Operating Hours</label>
            <input
              type="text"
              value={operatingHours}
              onChange={(e) => setOperatingHours(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      )}

      {user.role === 'ngo' && (
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NGO Name *</label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registration ID *</label>
              <input
                type="text"
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Daily Meal Capacity</label>
              <input
                type="number"
                min={1}
                max={50000}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={vehicleAvailable}
              onChange={(e) => setVehicleAvailable(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            Transport vehicle available for food pickup in Visakhapatnam
          </label>
          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">Accepted Food Categories</p>
            <div className="flex flex-wrap gap-2">
              {FOOD_CATEGORIES.map((cat) => {
                const active = acceptedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setAcceptedCategories((prev) =>
                        active ? prev.filter((c) => c !== cat) : [...prev, cat]
                      )
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {user.role === 'individual_donor' && (
        <div className="pt-2 border-t border-slate-100">
          <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Pickup Window</label>
          <input
            type="text"
            value={pickupWindow}
            onChange={(e) => setPickupWindow(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      )}

      {user.role === 'event_organizer' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Organization / Venue Group</label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Typical Event Types</label>
            <input
              type="text"
              value={eventTypes}
              onChange={(e) => setEventTypes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-slate-100">
        <VizagAddressPicker
          value={location}
          onChange={setLocation}
          hasMapsApiKey={hasMapsApiKey}
          labelPrefix="Registered"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save Profile Changes
        </button>
      </div>
    </form>
  );
};
