import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Edit3,
  Flame,
  PlusCircle,
  Sparkles,
  Store,
  Trophy,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  respondToDonationRequest,
  updateDonationStatusByDonor,
} from '../services/foodBridgeService';
import {
  AiMatchResult,
  BadgeRecord,
  DonationRecord,
  DonationRequestRecord,
  NotificationRecord,
  PublicProfile,
  RestaurantProfile,
  RewardRecord,
  StreakRecord,
  UserProfile,
} from '../types';
import { DonationForm } from './DonationForm';
import { GamificationPanel } from './GamificationPanel';
import { LeaderboardView } from './LeaderboardView';
import { NotificationsPanel } from './NotificationsPanel';
import { ProfileSettingsPanel } from './ProfileSettingsPanel';

interface Props {
  user: UserProfile;
  restaurantProfile: RestaurantProfile | null;
  donations: DonationRecord[];
  requests: DonationRequestRecord[];
  reward: RewardRecord | null;
  streak: StreakRecord | null;
  badges: BadgeRecord[];
  notifications: NotificationRecord[];
  publicProfiles: PublicProfile[];
  hasMapsApiKey: boolean;
}

type RestaurantTab =
  | 'overview'
  | 'add'
  | 'listings'
  | 'history'
  | 'gamification'
  | 'leaderboard'
  | 'notifications'
  | 'profile';

export const RestaurantDashboard: React.FC<Props> = ({
  user,
  restaurantProfile,
  donations,
  requests,
  reward,
  streak,
  badges,
  notifications,
  publicProfiles,
  hasMapsApiKey,
}) => {
  const [activeTab, setActiveTab] = useState<RestaurantTab>('overview');
  const [editingDonation, setEditingDonation] = useState<DonationRecord | null>(null);
  const [aiResultBanner, setAiResultBanner] = useState<AiMatchResult | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myDonations = useMemo(
    () => donations.filter((d) => d.donorId === user.uid),
    [donations, user.uid]
  );

  const activeListings = useMemo(
    () =>
      myDonations.filter(
        (d) => !['Distributed', 'Expired', 'Cancelled'].includes(d.status)
      ),
    [myDonations]
  );

  const myRequests = useMemo(
    () => requests.filter((r) => r.donorId === user.uid),
    [requests, user.uid]
  );

  const unreadAlerts = notifications.filter((n) => !n.read).length;

  const leaderboardRank = useMemo(() => {
    const sorted = publicProfiles
      .filter((p) => p.role !== 'ngo' && p.accountStatus === 'active')
      .sort((a, b) => (b.points !== a.points ? b.points - a.points : b.totalMeals - a.totalMeals));
    const idx = sorted.findIndex((p) => p.uid === user.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [publicProfiles, user.uid]);

  const handleDecision = async (
    req: DonationRequestRecord,
    donation: DonationRecord,
    decision: 'Approved' | 'Rejected'
  ) => {
    setErrorMsg(null);
    setBusyId(req.requestId);
    try {
      await respondToDonationRequest({
        request: req,
        donation,
        decision,
        allRequestsForDonation: myRequests.filter((r) => r.donationId === donation.donationId),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (
    donation: DonationRecord,
    nextStatus: 'Ready for Pickup' | 'Cancelled'
  ) => {
    setErrorMsg(null);
    setBusyId(donation.donationId);
    try {
      await updateDonationStatusByDonor(donation, nextStatus);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusyId(null);
    }
  };

  const restaurantName = restaurantProfile?.businessName || user.name;

  const tabs: Array<{ id: RestaurantTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'add', label: 'Add Surplus Food' },
    { id: 'listings', label: `Active Listings (${activeListings.length})` },
    { id: 'history', label: 'Donation History' },
    { id: 'gamification', label: 'Rewards & Streaks' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'notifications', label: `Alerts (${unreadAlerts})` },
    { id: 'profile', label: 'Restaurant Profile' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700">
            Restaurant Partner · {restaurantProfile?.cuisineType || 'Kitchen'} · {user.locality}, Visakhapatnam
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">{restaurantName}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setEditingDonation(null);
                setActiveTab(tab.id);
              }}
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

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {aiResultBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
              <Sparkles className="w-4 h-4 text-orange-600" />
              <span>Surplus Food Listed & Matched with Verified Visakhapatnam NGOs</span>
            </div>
            <button
              type="button"
              onClick={() => setAiResultBanner(null)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-slate-700">{aiResultBanner.summary}</p>
          {aiResultBanner.recommendations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {aiResultBanner.recommendations.map((rec) => (
                <div key={rec.ngoId} className="bg-white border border-emerald-200 rounded-lg p-3">
                  <p className="text-xs font-bold text-slate-900">{rec.organizationName}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {rec.distanceLabel} · Match {rec.matchScore}% · {rec.urgencyLevel}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">{rec.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editingDonation && (
        <DonationForm
          user={user}
          donorDisplayName={restaurantName}
          hasMapsApiKey={hasMapsApiKey}
          editingDonation={editingDonation}
          onSuccess={() => setEditingDonation(null)}
          onCancel={() => setEditingDonation(null)}
        />
      )}

      {activeTab === 'overview' && !editingDonation && (
        <div className="space-y-6">
          {/* Restaurant Profile Summary + KPIs */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
                <Store className="w-4 h-4" />
                <span>Restaurant Profile</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">{restaurantName}</h2>
              <p className="text-xs text-slate-600">
                {user.address} · {user.locality}, Visakhapatnam
              </p>
              <p className="text-xs text-slate-500">
                Hours: {restaurantProfile?.operatingHours || '9:00 AM - 11:00 PM'}
                {restaurantProfile?.fssaiNumber ? ` · FSSAI: ${restaurantProfile.fssaiNumber}` : ''}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('add')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 text-white text-xs font-semibold rounded-lg hover:bg-orange-700 whitespace-nowrap"
                >
                  <PlusCircle className="w-4 h-4" />
                  Post Kitchen Surplus
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <span className="text-xs text-slate-500">Total Donations</span>
                <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                  {myDonations.length}
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {restaurantProfile?.totalDonations ?? 0} distributed
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <span className="text-xs text-slate-500">Meals Contributed</span>
                <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                  {reward?.totalVerifiedMeals ?? 0}
                </p>
                <p className="text-xs text-slate-500 mt-1">Verified rescues</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <span className="text-xs text-slate-500">Reward Points</span>
                <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono-num tabular-nums">
                  {reward?.points ?? 0}
                </p>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-orange-600" />
                  Rank {leaderboardRank ? `#${leaderboardRank}` : '—'}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <span className="text-xs text-slate-500">Donation Streak</span>
                <p className="text-2xl font-bold text-orange-600 mt-2 font-mono-num tabular-nums flex items-center gap-1.5">
                  <Flame className="w-5 h-5" />
                  {streak?.currentStreak ?? 0}d
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {badges.length} badge(s)
                </p>
              </div>
            </div>
          </div>

          {/* Active Collection & NGO Requests */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                NGO Collection Status & Incoming Requests
              </h3>
              <span className="text-xs text-slate-500 font-mono-num tabular-nums">
                {activeListings.length} active listing(s)
              </span>
            </div>

            {activeListings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No active surplus listings right now. Click "Post Kitchen Surplus" to list available meals.
              </div>
            ) : (
              <div className="space-y-4">
                {activeListings.map((don) => {
                  const reqs = myRequests.filter(
                    (r) => r.donationId === don.donationId && r.status === 'Pending'
                  );
                  return (
                    <div
                      key={don.donationId}
                      className="border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-500">
                            {don.category} · Serves {don.servings} · {don.locality} · Status:{' '}
                            <strong className="text-slate-900">{don.status}</strong>
                          </p>
                          <h4 className="text-sm font-bold text-slate-900 mt-0.5">{don.foodName}</h4>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {don.quantityDescription} · Expires {don.expiresAt.replace('T', ' ')}
                          </p>
                          {don.assignedNgoName && (
                            <p className="text-xs font-medium text-emerald-700 mt-1 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Assigned NGO: {don.assignedNgoName}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {(don.status === 'Available' || don.status === 'Requested') && (
                            <button
                              type="button"
                              onClick={() => setEditingDonation(don)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit Listing
                            </button>
                          )}
                          {don.status === 'Accepted' && (
                            <button
                              type="button"
                              disabled={busyId === don.donationId}
                              onClick={() => void handleStatusChange(don, 'Ready for Pickup')}
                              className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                            >
                              Ready for Pickup
                            </button>
                          )}
                          {['Available', 'Requested', 'Accepted'].includes(don.status) && (
                            <button
                              type="button"
                              disabled={busyId === don.donationId}
                              onClick={() => void handleStatusChange(don, 'Cancelled')}
                              className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>

                      {reqs.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          <p className="text-xs font-semibold text-slate-800">
                            Pending NGO Requests
                          </p>
                          {reqs.map((req) => (
                            <div
                              key={req.requestId}
                              className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{req.ngoName}</p>
                                <p className="text-xs text-slate-600">
                                  {req.ngoLocality} · ETA: {req.pickupEta}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === req.requestId}
                                  onClick={() => void handleDecision(req, don, 'Approved')}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === req.requestId}
                                  onClick={() => void handleDecision(req, don, 'Rejected')}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-white whitespace-nowrap"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'add' && !editingDonation && (
        <DonationForm
          user={user}
          donorDisplayName={restaurantName}
          hasMapsApiKey={hasMapsApiKey}
          onSuccess={(aiMatch) => {
            setAiResultBanner(aiMatch);
            setActiveTab('overview');
          }}
        />
      )}

      {activeTab === 'listings' && !editingDonation && (
        <div className="space-y-4">
          {activeListings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              No active surplus listings.
            </div>
          ) : (
            activeListings.map((don) => (
              <div key={don.donationId} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {don.category} · {don.servings} meals · {don.locality} · {don.status}
                  </p>
                  <h4 className="text-base font-bold text-slate-900 mt-0.5">{don.foodName}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">{don.description}</p>
                </div>
                {(don.status === 'Available' || don.status === 'Requested') && (
                  <button
                    type="button"
                    onClick={() => setEditingDonation(don)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Food Listing
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Restaurant Donation History</h3>
          </div>
          {myDonations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No donations recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Food Item</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Meals</th>
                    <th className="py-3 px-4">Expiry</th>
                    <th className="py-3 px-4">Assigned NGO</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myDonations.map((d) => (
                    <tr key={d.donationId} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{d.foodName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{d.category}</td>
                      <td className="py-3 px-4 text-right font-mono-num tabular-nums">{d.servings}</td>
                      <td className="py-3 px-4 text-xs font-mono-num text-slate-600">
                        {d.expiresAt.replace('T', ' ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{d.assignedNgoName || '—'}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
          roleProfile={restaurantProfile}
          hasMapsApiKey={hasMapsApiKey}
        />
      )}
    </div>
  );
};
