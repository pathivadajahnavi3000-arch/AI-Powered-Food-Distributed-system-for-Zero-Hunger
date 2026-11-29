import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  PackageCheck,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { VIZAG_LOCALITIES, describeProximity } from '../data/vizagLocalities';
import {
  fetchPickupContact,
  requestDonation,
  updateDonationStatusByNgo,
} from '../services/foodBridgeService';
import {
  DonationRecord,
  DonationRequestRecord,
  FOOD_CATEGORIES,
  NgoProfile,
  NotificationRecord,
  PickupContactRecord,
  UserProfile,
} from '../types';
import { NotificationsPanel } from './NotificationsPanel';
import { ProfileSettingsPanel } from './ProfileSettingsPanel';
import { VizagMap } from './VizagMap';

interface Props {
  user: UserProfile;
  ngoProfile: NgoProfile | null;
  donations: DonationRecord[];
  myRequests: DonationRequestRecord[];
  notifications: NotificationRecord[];
  hasMapsApiKey: boolean;
}

type NgoTab = 'discover' | 'pickups' | 'completed' | 'notifications' | 'profile';

export const NgoDashboard: React.FC<Props> = ({
  user,
  ngoProfile,
  donations,
  myRequests,
  notifications,
  hasMapsApiKey,
}) => {
  const [activeTab, setActiveTab] = useState<NgoTab>('discover');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [localityFilter, setLocalityFilter] = useState('All');
  const [minServings, setMinServings] = useState(0);
  const [expiryWindowHours, setExpiryWindowHours] = useState(0); // 0 = all
  const [sortByDistance, setSortByDistance] = useState(true);

  const [requestModalDonation, setRequestModalDonation] = useState<DonationRecord | null>(null);
  const [pickupEta, setPickupEta] = useState('Within 45 mins');
  const [requestNotes, setRequestNotes] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [contactCache, setContactCache] = useState<Record<string, PickupContactRecord>>({});

  const isVerified = ngoProfile?.verificationStatus === 'verified';
  const unreadCount = notifications.filter((n) => !n.read).length;

  const requestedDonationIds = useMemo(
    () => new Set(myRequests.map((r) => r.donationId)),
    [myRequests]
  );

  const availableDonations = useMemo(() => {
    const nowMs = Date.now();
    const list = donations
      .filter((d) => d.status === 'Available' || d.status === 'Requested')
      .filter((d) => (categoryFilter === 'All' ? true : d.category === categoryFilter))
      .filter((d) => (localityFilter === 'All' ? true : d.locality === localityFilter))
      .filter((d) => d.servings >= minServings)
      .filter((d) => {
        if (expiryWindowHours <= 0) return true;
        const expMs = Date.parse(d.expiresAt);
        if (Number.isNaN(expMs)) return true;
        return expMs >= nowMs && expMs - nowMs <= expiryWindowHours * 3600 * 1000;
      })
      .map((d) => {
        const proximity = ngoProfile
          ? describeProximity(
              {
                locality: ngoProfile.locality,
                locationSource: ngoProfile.locationSource,
                verifiedLat: ngoProfile.verifiedLat,
                verifiedLng: ngoProfile.verifiedLng,
              },
              {
                locality: d.locality,
                locationSource: d.locationSource,
                verifiedLat: d.verifiedLat,
                verifiedLng: d.verifiedLng,
              }
            )
          : { sortKey: 10, label: d.locality };
        return { donation: d, proximity };
      });

    if (sortByDistance) {
      list.sort((a, b) => a.proximity.sortKey - b.proximity.sortKey);
    }
    return list;
  }, [donations, categoryFilter, localityFilter, minServings, expiryWindowHours, sortByDistance, ngoProfile]);

  const acceptedPickups = useMemo(
    () =>
      donations.filter(
        (d) =>
          d.assignedNgoId === user.uid &&
          ['Accepted', 'Ready for Pickup', 'Collected'].includes(d.status)
      ),
    [donations, user.uid]
  );

  const completedDistributions = useMemo(
    () =>
      donations.filter(
        (d) => d.assignedNgoId === user.uid && d.status === 'Distributed'
      ),
    [donations, user.uid]
  );

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestModalDonation || !ngoProfile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(requestModalDonation.donationId);
    try {
      await requestDonation({
        donation: requestModalDonation,
        ngo: ngoProfile,
        pickupEta,
        notes: requestNotes,
      });
      setSuccessMsg(`Request sent to ${requestModalDonation.donorName} for "${requestModalDonation.foodName}".`);
      setRequestModalDonation(null);
      setRequestNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadContact = async (donationId: string) => {
    setErrorMsg(null);
    setBusyId(`contact_${donationId}`);
    try {
      const contact = await fetchPickupContact(donationId);
      if (contact) {
        setContactCache((prev) => ({ ...prev, [donationId]: contact }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load pickup details.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCollectionUpdate = async (
    donation: DonationRecord,
    nextStatus: 'Collected' | 'Distributed'
  ) => {
    if (!ngoProfile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(donation.donationId);
    try {
      const res = await updateDonationStatusByNgo({
        donation,
        ngo: ngoProfile,
        nextStatus,
      });
      if (nextStatus === 'Distributed') {
        setSuccessMsg(
          `Marked "${donation.foodName}" as Distributed! Donor awarded ${res.awardedPoints} points.`
        );
      } else {
        setSuccessMsg(`Marked "${donation.foodName}" as Collected.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update pickup status.');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: NgoTab; label: string }> = [
    { id: 'discover', label: `Available Food (${availableDonations.length})` },
    { id: 'pickups', label: `Accepted Pickups (${acceptedPickups.length})` },
    { id: 'completed', label: `Completed (${completedDistributions.length})` },
    { id: 'notifications', label: `Alerts (${unreadCount})` },
    { id: 'profile', label: 'NGO Profile' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Verification Status */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className="text-emerald-700">
              NGO Partner · {ngoProfile?.locality || user.locality}, Visakhapatnam
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                isVerified
                  ? 'text-emerald-700 font-semibold'
                  : 'text-amber-700 font-semibold'
              }
            >
              Verification: {(ngoProfile?.verificationStatus || 'pending').toUpperCase()}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            {ngoProfile?.organizationName || user.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!isVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-950">
              NGO Verification Required Before Claiming Food
            </p>
            <p className="text-xs text-amber-900 mt-0.5">
              Your organization status is currently <strong>{ngoProfile?.verificationStatus || 'pending'}</strong>. Only Admin-verified Visakhapatnam NGOs can request and collect surplus food.
              {ngoProfile?.rejectionReason ? ` Note: ${ngoProfile.rejectionReason}` : ''}
            </p>
          </div>
        </div>
      )}

      {/* NGO Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Verification Status</span>
          <p className="text-base font-bold text-slate-900 mt-2 flex items-center gap-1.5">
            {isVerified ? (
              <>
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Verified NGO
              </>
            ) : (
              <>
                <Clock className="w-4 h-4 text-amber-600" />
                Pending Review
              </>
            )}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Active Requests</span>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
            {myRequests.filter((r) => r.status === 'Pending').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Completed Distributions</span>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
            {ngoProfile?.totalDistributed ?? completedDistributions.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Total Meals Distributed</span>
          <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono-num tabular-nums">
            {ngoProfile?.totalMealsDistributed ?? 0}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {activeTab === 'discover' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Food Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="All">All Categories</option>
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Vizag Locality</label>
              <select
                value={localityFilter}
                onChange={(e) => setLocalityFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="All">All Visakhapatnam</option>
                {VIZAG_LOCALITIES.map((l) => (
                  <option key={l.name} value={l.name}>{l.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Min Servings</label>
              <input
                type="number"
                min={0}
                value={minServings}
                onChange={(e) => setMinServings(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Expiry Window</label>
              <select
                value={expiryWindowHours}
                onChange={(e) => setExpiryWindowHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value={0}>Any expiry time</option>
                <option value={2}>Urgent (within 2 hrs)</option>
                <option value={4}>Within 4 hours</option>
                <option value={8}>Within 8 hours</option>
                <option value={24}>Within 24 hours</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs text-slate-700 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sortByDistance}
                  onChange={(e) => setSortByDistance(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                Sort nearest first
              </label>
            </div>
          </div>

          <VizagMap
            donations={availableDonations.map((x) => x.donation)}
            ngos={ngoProfile ? [ngoProfile] : []}
            hasMapsApiKey={hasMapsApiKey}
            heightClass="h-72"
          />

          {availableDonations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <PackageCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">No matching surplus donations in Visakhapatnam</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing filters or check back as local restaurants and donors submit surplus food.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {availableDonations.map(({ donation: d, proximity }) => {
                const alreadyRequested = requestedDonationIds.has(d.donationId);
                const isAiRecommended = d.recommendedNgoIds?.includes(user.uid);
                return (
                  <div
                    key={d.donationId}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          {d.category} · {d.servings} meals · {d.locality}
                        </span>
                        <span className="font-medium text-emerald-700">
                          {proximity.label}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{d.foodName}</h3>
                      <p className="text-xs text-slate-600">
                        Donor: {d.donorName} · {d.quantityDescription}
                      </p>
                      <p className="text-xs text-slate-600 line-clamp-2">{d.description}</p>
                      <p className="text-xs font-mono-num text-slate-500">
                        Prepared: {d.preparedAt.replace('T', ' ')} · Expires: {d.expiresAt.replace('T', ' ')}
                      </p>
                      {isAiRecommended && (
                        <p className="text-xs font-semibold text-orange-700">
                          Recommended by FoodBridge AI for your NGO capacity & proximity
                        </p>
                      )}
                      {d.imageUrl && (
                        <img
                          src={d.imageUrl}
                          alt={d.foodName}
                          referrerPolicy="no-referrer"
                          className="w-full h-36 object-cover rounded-lg border border-slate-200 mt-2"
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        Status: <strong className="text-slate-800">{d.status}</strong>
                      </span>
                      {alreadyRequested ? (
                        <span className="text-xs font-semibold text-emerald-700">
                          Request Submitted
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!isVerified}
                          onClick={() => setRequestModalDonation(d)}
                          className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap"
                        >
                          {isVerified ? 'Request Food Pickup' : 'Verification Required'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'pickups' && (
        <div className="space-y-4">
          {acceptedPickups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No approved pickups in progress. Once a donor approves your request, pickup address and phone details unlock here.
            </div>
          ) : (
            acceptedPickups.map((d) => {
              const contact = contactCache[d.donationId];
              return (
                <div
                  key={d.donationId}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {d.locality}, Visakhapatnam · {d.servings} meals · Status:{' '}
                        <strong className="text-emerald-800">{d.status}</strong>
                      </p>
                      <h3 className="text-base font-bold text-slate-900 mt-1">{d.foodName}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Donor: {d.donorName} · {d.quantityDescription}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!contact && (
                        <button
                          type="button"
                          disabled={busyId === `contact_${d.donationId}`}
                          onClick={() => void handleLoadContact(d.donationId)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                          View Pickup Info
                        </button>
                      )}

                      {(d.status === 'Accepted' || d.status === 'Ready for Pickup') && (
                        <button
                          type="button"
                          disabled={busyId === d.donationId}
                          onClick={() => void handleCollectionUpdate(d, 'Collected')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-orange-600 text-white rounded-lg hover:bg-orange-700 whitespace-nowrap"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          Mark Collected
                        </button>
                      )}

                      {d.status === 'Collected' && (
                        <button
                          type="button"
                          disabled={busyId === d.donationId}
                          onClick={() => void handleCollectionUpdate(d, 'Distributed')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Distribution Completed
                        </button>
                      )}
                    </div>
                  </div>

                  {contact && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3.5 text-xs space-y-1">
                      <p className="font-semibold text-emerald-900">
                        Verified Pickup Information (Unlocked Post-Approval)
                      </p>
                      <p className="text-slate-800">
                        <strong>Address:</strong> {contact.fullAddress}, {d.locality}, Visakhapatnam
                      </p>
                      <p className="text-slate-800 flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          {contact.contactName} · <span className="font-mono-num">{contact.contactPhone}</span>
                        </span>
                      </p>
                      {contact.pickupNotes && (
                        <p className="text-slate-600">
                          <strong>Notes:</strong> {contact.pickupNotes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'completed' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Completed NGO Distributions</h3>
          </div>
          {completedDistributions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No completed distributions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Food Item</th>
                    <th className="py-3 px-4">Donor</th>
                    <th className="py-3 px-4">Locality</th>
                    <th className="py-3 px-4 text-right">Meals Distributed</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {completedDistributions.map((d) => (
                    <tr key={d.donationId}>
                      <td className="py-3 px-4 font-medium text-slate-900">{d.foodName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{d.donorName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{d.locality}</td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums font-semibold text-emerald-700">
                        {d.servings}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-emerald-700">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'notifications' && (
        <NotificationsPanel notifications={notifications} />
      )}

      {activeTab === 'profile' && (
        <ProfileSettingsPanel
          user={user}
          roleProfile={ngoProfile}
          hasMapsApiKey={hasMapsApiKey}
        />
      )}

      {/* Request Modal */}
      {requestModalDonation && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRequest}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Request Pickup: {requestModalDonation.foodName}
            </h3>
            <p className="text-xs text-slate-600">
              {requestModalDonation.servings} servings in {requestModalDonation.locality}, Visakhapatnam.
              Pickup address & contact phone will unlock once {requestModalDonation.donorName} approves.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estimated Pickup Arrival Time *
              </label>
              <input
                type="text"
                value={pickupEta}
                onChange={(e) => setPickupEta(e.target.value)}
                required
                maxLength={60}
                placeholder="e.g., Within 30 minutes"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Notes for Donor (Optional)
              </label>
              <textarea
                rows={2}
                value={requestNotes}
                onChange={(e) => setRequestNotes(e.target.value)}
                maxLength={300}
                placeholder="Vehicle details, volunteer name, or container readiness..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRequestModalDonation(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === requestModalDonation.donationId}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60"
              >
                {busyId === requestModalDonation.donationId && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Send Pickup Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
