import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Sparkles } from 'lucide-react';
import { uploadFoodImage } from '../firebase';
import { makeId, submitDonation, updateDonationListing } from '../services/foodBridgeService';
import {
  AiMatchResult,
  DonationRecord,
  EventRecord,
  FOOD_CATEGORIES,
  FoodCategory,
  UserProfile,
} from '../types';
import { VizagAddressPicker, VizagLocationValue } from './VizagAddressPicker';

interface Props {
  user: UserProfile;
  donorDisplayName: string;
  hasMapsApiKey: boolean;
  editingDonation?: DonationRecord | null;
  events?: EventRecord[];
  onSuccess: (aiMatch: AiMatchResult | null) => void;
  onCancel?: () => void;
}

export const DonationForm: React.FC<Props> = ({
  user,
  donorDisplayName,
  hasMapsApiKey,
  editingDonation,
  events = [],
  onSuccess,
  onCancel,
}) => {
  const isEditing = Boolean(editingDonation);

  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  const plusFourHours = new Date(Date.now() + 4 * 60 * 60 * 1000 - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  const [foodName, setFoodName] = useState(editingDonation?.foodName ?? '');
  const [category, setCategory] = useState<FoodCategory>(editingDonation?.category ?? 'Cooked Meals');
  const [quantityDescription, setQuantityDescription] = useState(
    editingDonation?.quantityDescription ?? ''
  );
  const [servings, setServings] = useState<number>(editingDonation?.servings ?? 20);
  const [preparedAt, setPreparedAt] = useState(editingDonation?.preparedAt ?? nowLocal);
  const [expiresAt, setExpiresAt] = useState(editingDonation?.expiresAt ?? plusFourHours);
  const [selectedEventId, setSelectedEventId] = useState(editingDonation?.eventId ?? '');
  const [location, setLocation] = useState<VizagLocationValue>({
    locality: editingDonation?.locality ?? user.locality,
    address: editingDonation?.addressAreaHint ?? user.address,
    locationSource: editingDonation?.locationSource ?? user.locationSource,
    placeId: editingDonation?.placeId ?? user.placeId,
    verifiedLat: editingDonation?.verifiedLat ?? user.verifiedLat,
    verifiedLng: editingDonation?.verifiedLng ?? user.verifiedLng,
  });
  const [description, setDescription] = useState(editingDonation?.description ?? '');
  const [contactName, setContactName] = useState(user.name);
  const [contactPhone, setContactPhone] = useState(user.phone);
  const [pickupNotes, setPickupNotes] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!location.locality) {
      setError('Please select a Visakhapatnam locality.');
      return;
    }
    if (Date.parse(expiresAt) <= Date.parse(preparedAt)) {
      setError('Expiry date/time must be after the food preparation time.');
      return;
    }
    if (servings < 1 || servings > 50000) {
      setError('Estimated meals/servings must be between 1 and 50,000.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && editingDonation) {
        await updateDonationListing(editingDonation.donationId, {
          foodName,
          category,
          quantityDescription,
          servings,
          preparedAt,
          expiresAt,
          locality: location.locality,
          addressAreaHint: location.address,
          description,
        });
        onSuccess(null);
        return;
      }

      const donationId = makeId('don');
      let imageUrl: string | undefined;
      if (imageFile) {
        try {
          imageUrl = await uploadFoodImage(imageFile, donationId);
        } catch (imgErr) {
          // Non-fatal if Storage rules/CORS not configured; show notice or continue without image
          console.warn('Food photo upload skipped:', imgErr);
        }
      }

      const matchedEvent = events.find((ev) => ev.eventId === selectedEventId);
      const donorRole =
        user.role === 'restaurant'
          ? 'restaurant'
          : user.role === 'event_organizer'
          ? 'event_organizer'
          : 'individual_donor';

      const result = await submitDonation({
        donationId,
        donorId: user.uid,
        donorName: donorDisplayName,
        donorRole,
        eventId: matchedEvent?.eventId,
        eventName: matchedEvent?.eventName,
        foodName,
        category,
        quantityDescription,
        servings,
        preparedAt,
        expiresAt,
        locality: location.locality,
        fullAddress: location.address,
        addressAreaHint: location.locality,
        locationSource: location.locationSource,
        placeId: location.placeId,
        verifiedLat: location.verifiedLat,
        verifiedLng: location.verifiedLng,
        description,
        imageUrl,
        contactName,
        contactPhone,
        pickupNotes,
      });

      onSuccess(result.aiMatch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save donation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {isEditing ? 'Edit Surplus Food Listing' : 'Donate Surplus Food (Visakhapatnam Only)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            AI will automatically match your listing with nearby verified NGOs in Visakhapatnam.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 border border-slate-200 rounded-lg whitespace-nowrap"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {events.length > 0 && !isEditing && (
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Link to Registered Event (Optional)
          </label>
          <select
            value={selectedEventId}
            onChange={(e) => {
              const evt = events.find((ev) => ev.eventId === e.target.value);
              setSelectedEventId(e.target.value);
              if (evt) {
                setLocation({
                  locality: evt.locality,
                  address: evt.address,
                  locationSource: evt.locationSource,
                  placeId: evt.placeId,
                  verifiedLat: evt.verifiedLat,
                  verifiedLng: evt.verifiedLng,
                });
              }
            }}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Standalone surplus donation</option>
            {events.map((ev) => (
              <option key={ev.eventId} value={ev.eventId}>
                {ev.eventName} · {ev.locality} ({ev.eventDate})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Food Name *
          </label>
          <input
            type="text"
            value={foodName}
            onChange={(e) => setFoodName(e.target.value)}
            placeholder="e.g., Veg Biryani & Dal Fry Trays"
            required
            maxLength={140}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Food Category *
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as FoodCategory)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {FOOD_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Quantity / Packaging Details *
          </label>
          <input
            type="text"
            value={quantityDescription}
            onChange={(e) => setQuantityDescription(e.target.value)}
            placeholder="e.g., 4 insulated containers (12 kg)"
            required
            maxLength={100}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Estimated People / Meals Served *
          </label>
          <input
            type="number"
            min={1}
            max={50000}
            value={servings}
            onChange={(e) => setServings(Number(e.target.value))}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono-num"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Preparation Date & Time *
          </label>
          <input
            type="datetime-local"
            value={preparedAt}
            onChange={(e) => setPreparedAt(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono-num"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Safe Consumption Expiry Time *
          </label>
          <input
            type="datetime-local"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono-num"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100">
        <VizagAddressPicker
          value={location}
          onChange={setLocation}
          hasMapsApiKey={hasMapsApiKey}
          labelPrefix="Pickup"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Food Description & Storage Condition *
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe ingredients, allergens, storage temperature, and whether containers are provided..."
          required
          maxLength={600}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {!isEditing && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pickup Contact Name *
            </label>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              required
              maxLength={120}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pickup Contact Phone *
            </label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              required
              minLength={8}
              maxLength={20}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Optional Food Photo
            </label>
            <label className="flex items-center gap-2 px-3 py-2 text-sm border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 text-slate-600">
              <ImagePlus className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="truncate">
                {imageFile ? imageFile.name : 'Upload photo (max 5 MB)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pickup Instructions (Shared only after NGO approval)
            </label>
            <input
              type="text"
              value={pickupNotes}
              onChange={(e) => setPickupNotes(e.target.value)}
              placeholder="e.g., Enter through service gate near Dwaraka Nagar main road"
              maxLength={300}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      )}

      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
        <strong>Food Handling Notice:</strong> Uploaded photos are for packaging reference only. Both donor and NGO volunteers must physically verify preparation time, temperature, and expiry before distribution.
      </div>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {isEditing ? 'Saving Changes...' : 'Submitting & Matching NGOs...'}
            </>
          ) : (
            <>
              {isEditing ? <CheckCircle2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              {isEditing ? 'Save Listing Updates' : 'Post Food Donation'}
            </>
          )}
        </button>
      </div>
    </form>
  );
};
