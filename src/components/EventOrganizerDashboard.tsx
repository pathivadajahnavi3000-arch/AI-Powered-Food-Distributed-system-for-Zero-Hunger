import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  PlusCircle,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { describeProximity } from '../data/vizagLocalities';
import {
  createEventRecord,
  fetchVerifiedNgos,
  respondToDonationRequest,
  updateDonationStatusByDonor,
} from '../services/foodBridgeService';
import {
  AiMatchResult,
  BadgeRecord,
  DonationRecord,
  DonationRequestRecord,
  EventOrganizerProfile,
  EventRecord,
  NgoProfile,
  NotificationRecord,
  PublicProfile,
  RewardRecord,
  StreakRecord,
  UserProfile,
} from '../types';
import { DonationForm } from './DonationForm';
import { GamificationPanel } from './GamificationPanel';
import { LeaderboardView } from './LeaderboardView';
import { NotificationsPanel } from './NotificationsPanel';
import { ProfileSettingsPanel } from './ProfileSettingsPanel';
import { VizagAddressPicker, VizagLocationValue } from './VizagAddressPicker';

interface Props {
  user: UserProfile;
  organizerProfile: EventOrganizerProfile | null;
  events: EventRecord[];
  donations: DonationRecord[];
  requests: DonationRequestRecord[];
  reward: RewardRecord | null;
  streak: StreakRecord | null;
  badges: BadgeRecord[];
  notifications: NotificationRecord[];
  publicProfiles: PublicProfile[];
  hasMapsApiKey: boolean;
}

type OrgTab =
  | 'overview'
  | 'register-event'
  | 'donate-surplus'
  | 'nearby-ngos'
  | 'gamification'
  | 'leaderboard'
  | 'notifications'
  | 'profile';

export const EventOrganizerDashboard: React.FC<Props> = ({
  user,
  organizerProfile,
  events,
  donations,
  requests,
  reward,
  streak,
  badges,
  notifications,
  publicProfiles,
  hasMapsApiKey,
}) => {
  const [activeTab, setActiveTab] = useState<OrgTab>('overview');
  const [verifiedNgos, setVerifiedNgos] = useState<NgoProfile[]>([]);
  const [aiMatchBanner, setAiMatchBanner] = useState<AiMatchResult | null>(null);

  // Event registration form state
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedGuests, setExpectedGuests] = useState(150);
  const [eventLocation, setEventLocation] = useState<VizagLocationValue>({
    locality: user.locality,
    address: user.address,
    locationSource: user.locationSource,
    placeId: user.placeId,
    verifiedLat: user.verifiedLat,
    verifiedLng: user.verifiedLng,
  });
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void fetchVerifiedNgos()
      .then(setVerifiedNgos)
      .catch(() => setVerifiedNgos([]));
  }, []);

  const myEvents = useMemo(
    () => events.filter((e) => e.organizerId === user.uid),
    [events, user.uid]
  );

  const myDonations = useMemo(
    () => donations.filter((d) => d.donorId === user.uid),
    [donations, user.uid]
  );

  const myRequests = useMemo(
    () => requests.filter((r) => r.donorId === user.uid),
    [requests, user.uid]
  );

  const orgName = organizerProfile?.organizationName || user.name;
  const unreadAlerts = notifications.filter((n) => !n.read).length;

  const leaderboardRank = useMemo(() => {
    const sorted = publicProfiles
      .filter((p) => p.role !== 'ngo' && p.accountStatus === 'active')
      .sort((a, b) => (b.points !== a.points ? b.points - a.points : b.totalMeals - a.totalMeals));
    const idx = sorted.findIndex((p) => p.uid === user.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [publicProfiles, user.uid]);

  const handleRegisterEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEventError(null);
    if (!eventLocation.locality) {
      setEventError('Please select a Visakhapatnam locality.');
      return;
    }
    setCreatingEvent(true);
    try {
      await createEventRecord({
        organizerId: user.uid,
        organizerName: orgName,
        eventName,
        eventDate,
        expectedGuests,
        locality: eventLocation.locality,
        address: eventLocation.address,
        locationSource: eventLocation.locationSource,
        placeId: eventLocation.placeId,
        verifiedLat: eventLocation.verifiedLat,
        verifiedLng: eventLocation.verifiedLng,
        currentTotalEvents: organizerProfile?.totalEvents ?? myEvents.length,
      });
      setEventName('');
      setActiveTab('overview');
    } catch (err) {
      setEventError(err instanceof Error ? err.message : 'Unable to register event.');
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleRequestDecision = async (
    req: DonationRequestRecord,
    don: DonationRecord,
    decision: 'Approved' | 'Rejected'
  ) => {
    setBusyId(req.requestId);
    try {
      await respondToDonationRequest({
        request: req,
        donation: don,
        decision,
        allRequestsForDonation: myRequests.filter((r) => r.donationId === don.donationId),
      });
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: OrgTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'register-event', label: 'Register Event' },
    { id: 'donate-surplus', label: 'Submit Event Surplus' },
    { id: 'nearby-ngos', label: `Nearby NGOs (${verifiedNgos.length})` },
    { id: 'gamification', label: 'Rewards & Streaks' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'notifications', label: `Alerts (${unreadAlerts})` },
    { id: 'profile', label: 'Profile' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700">
            Event Organizer · {user.locality}, Visakhapatnam
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">{orgName}</h1>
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

      {aiMatchBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-emerald-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-600" />
              Event Surplus Posted & Matched with Verified NGOs
            </span>
            <button
              type="button"
              onClick={() => setAiMatchBanner(null)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-slate-700">{aiMatchBanner.summary}</p>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Registered Events</span>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {myEvents.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Surplus Submissions</span>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {myDonations.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Verified Meals Rescued</span>
              <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono-num tabular-nums">
                {reward?.totalVerifiedMeals ?? 0}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Reward Points</span>
              <p className="text-2xl font-bold text-orange-600 mt-2 font-mono-num tabular-nums">
                {reward?.points ?? 0}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Your Visakhapatnam Events</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('register-event')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Register Event
                </button>
              </div>
              {myEvents.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No events registered yet. Register a wedding, conference, or campus event to coordinate post-event food rescue.
                </p>
              ) : (
                <div className="space-y-3">
                  {myEvents.map((ev) => (
                    <div key={ev.eventId} className="border border-slate-200 rounded-lg p-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {ev.eventDate}
                        </span>
                        <span className="font-semibold text-slate-800">{ev.status}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">{ev.eventName}</h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {ev.locality}, Visakhapatnam · Expected Guests: {ev.expectedGuests}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Event Surplus Tracking</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('donate-surplus')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-800"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Report Surplus
                </button>
              </div>
              {myDonations.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No surplus food batches submitted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {myDonations.map((don) => {
                    const pendingReqs = myRequests.filter(
                      (r) => r.donationId === don.donationId && r.status === 'Pending'
                    );
                    return (
                      <div key={don.donationId} className="border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs text-slate-500">
                              {don.eventName ? `${don.eventName} · ` : ''}
                              {don.servings} meals · {don.status}
                            </p>
                            <h4 className="text-sm font-bold text-slate-900">{don.foodName}</h4>
                            {don.assignedNgoName && (
                              <p className="text-xs text-emerald-700 font-medium mt-0.5">
                                Assigned NGO: {don.assignedNgoName}
                              </p>
                            )}
                          </div>
                          {don.status === 'Accepted' && (
                            <button
                              type="button"
                              onClick={() => void updateDonationStatusByDonor(don, 'Ready for Pickup')}
                              className="px-2.5 py-1 text-xs font-semibold bg-emerald-700 text-white rounded-lg whitespace-nowrap"
                            >
                              Ready for Pickup
                            </button>
                          )}
                        </div>
                        {pendingReqs.map((req) => (
                          <div key={req.requestId} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs">
                            <span>
                              <strong>{req.ngoName}</strong> ({req.pickupEta})
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === req.requestId}
                                onClick={() => void handleRequestDecision(req, don, 'Approved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded font-medium"
                              >
                                <UserCheck className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === req.requestId}
                                onClick={() => void handleRequestDecision(req, don, 'Rejected')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded font-medium text-slate-700"
                              >
                                <XCircle className="w-3 h-3" />
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'register-event' && (
        <form onSubmit={handleRegisterEvent} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Register Visakhapatnam Event</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pre-register functions, banquets, or community gatherings so surplus meals can be routed rapidly.
            </p>
          </div>
          {eventError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {eventError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Event Name *</label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g., Beach Road Tech Summit Dinner"
                required
                maxLength={160}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Event Date *</label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expected Guests *</label>
              <input
                type="number"
                min={1}
                max={100000}
                value={expectedGuests}
                onChange={(e) => setExpectedGuests(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <VizagAddressPicker
            value={eventLocation}
            onChange={setEventLocation}
            hasMapsApiKey={hasMapsApiKey}
            labelPrefix="Event Venue"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingEvent}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
            >
              {creatingEvent && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Registered Event
            </button>
          </div>
        </form>
      )}

      {activeTab === 'donate-surplus' && (
        <DonationForm
          user={user}
          donorDisplayName={orgName}
          hasMapsApiKey={hasMapsApiKey}
          events={myEvents}
          onSuccess={(aiMatch) => {
            setAiMatchBanner(aiMatch);
            setActiveTab('overview');
          }}
        />
      )}

      {activeTab === 'nearby-ngos' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Verified NGOs Operating in Visakhapatnam
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sorted by proximity to {user.locality}, Visakhapatnam.
            </p>
          </div>
          {verifiedNgos.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No verified NGOs registered yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {verifiedNgos
                .map((n) => ({
                  ngo: n,
                  prox: describeProximity(
                    {
                      locality: user.locality,
                      locationSource: user.locationSource,
                      verifiedLat: user.verifiedLat,
                      verifiedLng: user.verifiedLng,
                    },
                    {
                      locality: n.locality,
                      locationSource: n.locationSource,
                      verifiedLat: n.verifiedLat,
                      verifiedLng: n.verifiedLng,
                    }
                  ),
                }))
                .sort((a, b) => a.prox.sortKey - b.prox.sortKey)
                .map(({ ngo, prox }) => (
                  <div key={ngo.uid} className="border border-slate-200 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified NGO
                      </span>
                      <span className="text-slate-500 inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {prox.label}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{ngo.organizationName}</h4>
                    <p className="text-xs text-slate-600">
                      Capacity: {ngo.capacityMealsPerDay} meals/day ·{' '}
                      {ngo.vehicleAvailable ? 'Pickup vehicle available' : 'Volunteer pickup'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Accepts: {ngo.acceptedCategories.join(', ')}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'gamification' && (
        <GamificationPanel
          reward={reward}
          streak={streak}
          badges={badges}
          leaderboardRank={leaderboardRank}
        />
      )}

      {activeTab === 'leaderboard' && (
        <LeaderboardView profiles={publicProfiles} currentUserId={user.uid} />
      )}

      {activeTab === 'notifications' && (
        <NotificationsPanel notifications={notifications} />
      )}

      {activeTab === 'profile' && (
        <ProfileSettingsPanel
          user={user}
          roleProfile={organizerProfile}
          hasMapsApiKey={hasMapsApiKey}
        />
      )}
    </div>
  );
};
