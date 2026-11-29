import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  Flame,
  HeartHandshake,
  PlusCircle,
  Sparkles,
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
  IndividualDonorProfile,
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

interface Props {
  user: UserProfile;
  donorProfile: IndividualDonorProfile | null;
  donations: DonationRecord[];
  requests: DonationRequestRecord[];
  reward: RewardRecord | null;
  streak: StreakRecord | null;
  badges: BadgeRecord[];
  notifications: NotificationRecord[];
  publicProfiles: PublicProfile[];
  hasMapsApiKey: boolean;
}

type DonorTab = 'overview' | 'donate' | 'history' | 'gamification' | 'leaderboard' | 'notifications' | 'profile';

export const DonorDashboard: React.FC<Props> = ({
  user,
  donorProfile,
  donations,
  requests,
  reward,
  streak,
  badges,
  notifications,
  publicProfiles,
  hasMapsApiKey,
}) => {
  const [activeTab, setActiveTab] = useState<DonorTab>('overview');
  const [aiResultBanner, setAiResultBanner] = useState<AiMatchResult | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const myDonations = useMemo(
    () => donations.filter((d) => d.donorId === user.uid),
    [donations, user.uid]
  );

  const myRequests = useMemo(
    () => requests.filter((r) => r.donorId === user.uid),
    [requests, user.uid]
  );

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  const leaderboardRank = useMemo(() => {
    const sorted = publicProfiles
      .filter((p) => p.role !== 'ngo' && p.accountStatus === 'active')
      .sort((a, b) => (b.points !== a.points ? b.points - a.points : b.totalMeals - a.totalMeals));
    const idx = sorted.findIndex((p) => p.uid === user.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [publicProfiles, user.uid]);

  const handleRequestAction = async (
    req: DonationRequestRecord,
    donation: DonationRecord,
    decision: 'Approved' | 'Rejected'
  ) => {
    setActionError(null);
    setActionBusy(req.requestId);
    try {
      const allForDonation = myRequests.filter((r) => r.donationId === donation.donationId);
      await respondToDonationRequest({
        request: req,
        donation,
        decision,
        allRequestsForDonation: allForDonation,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to process request.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleDonorStatusUpdate = async (
    donation: DonationRecord,
    nextStatus: 'Ready for Pickup' | 'Cancelled'
  ) => {
    setActionError(null);
    setActionBusy(donation.donationId);
    try {
      await updateDonationStatusByDonor(donation, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update donation status.');
    } finally {
      setActionBusy(null);
    }
  };

  const navItems: Array<{ id: DonorTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'donate', label: 'Donate Food' },
    { id: 'history', label: 'Donation History' },
    { id: 'gamification', label: 'Rewards & Streaks' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'notifications', label: `Alerts (${unreadNotifications})` },
    { id: 'profile', label: 'Profile' },
  ];

  return (
    <div className="space-y-6">
      {/* Workspace Header & Tab Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700">
            Individual Donor · {user.locality}, Visakhapatnam
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Welcome, {user.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {navItems.map((tab) => (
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

      {actionError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {actionError}
        </div>
      )}

      {aiResultBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
              <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
              <span>Donation Saved & AI Smart NGO Matching Complete</span>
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
                  <p className="text-xs text-slate-600 mt-1.5">{rec.reason}</p>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            {aiResultBanner.safetyReminder}
          </p>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Total Donations</span>
                <HeartHandshake className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {myDonations.length}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {donorProfile?.totalDonations ?? 0} verified completed
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Meals Contributed</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {reward?.totalVerifiedMeals ?? 0}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Distributed by NGOs</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Current Points</span>
                <Trophy className="w-4 h-4 text-orange-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {reward?.points ?? 0}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Milestone rewards</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Donation Streak</span>
                <Flame className="w-4 h-4 text-orange-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {streak?.currentStreak ?? 0}d
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Best: {streak?.longestStreak ?? 0}d
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Leaderboard Rank</span>
                <Award className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono-num tabular-nums">
                {leaderboardRank ? `#${leaderboardRank}` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {badges.length} badge(s) earned
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Active Listings & Pending NGO Requests
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('donate')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 text-white text-xs font-semibold rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              New Food Donation
            </button>
          </div>

          {myDonations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <HeartHandshake className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">No surplus donations submitted yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Share home-cooked or packaged surplus food in Visakhapatnam to help local verified NGOs reach families in need.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('donate')}
                className="mt-4 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 whitespace-nowrap"
              >
                Submit Your First Donation
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myDonations.map((don) => {
                const pendingReqs = myRequests.filter(
                  (r) => r.donationId === don.donationId && r.status === 'Pending'
                );
                return (
                  <div
                    key={don.donationId}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-500">
                          {don.category} · {don.locality} · Serves {don.servings} · Status: <strong className="text-slate-900">{don.status}</strong>
                        </p>
                        <h3 className="text-base font-bold text-slate-900 mt-1">{don.foodName}</h3>
                        <p className="text-xs text-slate-600 mt-1">
                          {don.quantityDescription} · Expires {don.expiresAt.replace('T', ' ')}
                        </p>
                        {don.assignedNgoName && (
                          <p className="text-xs font-medium text-emerald-700 mt-1">
                            Assigned NGO: {don.assignedNgoName}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {don.status === 'Accepted' && (
                          <button
                            type="button"
                            disabled={actionBusy === don.donationId}
                            onClick={() => void handleDonorStatusUpdate(don, 'Ready for Pickup')}
                            className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                          >
                            Mark Ready for Pickup
                          </button>
                        )}
                        {(don.status === 'Available' ||
                          don.status === 'Requested' ||
                          don.status === 'Accepted') && (
                          <button
                            type="button"
                            disabled={actionBusy === don.donationId}
                            onClick={() => void handleDonorStatusUpdate(don, 'Cancelled')}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                          >
                            Cancel Donation
                          </button>
                        )}
                      </div>
                    </div>

                    {pendingReqs.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-xs font-semibold text-slate-800">
                          Incoming Verified NGO Requests ({pendingReqs.length})
                        </p>
                        {pendingReqs.map((req) => (
                          <div
                            key={req.requestId}
                            className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3"
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{req.ngoName}</p>
                              <p className="text-xs text-slate-600">
                                {req.ngoLocality} · Pickup ETA: {req.pickupEta}
                                {req.notes ? ` · "${req.notes}"` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={actionBusy === req.requestId}
                                onClick={() => void handleRequestAction(req, don, 'Approved')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Approve NGO
                              </button>
                              <button
                                type="button"
                                disabled={actionBusy === req.requestId}
                                onClick={() => void handleRequestAction(req, don, 'Rejected')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-white whitespace-nowrap"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Decline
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
      )}

      {activeTab === 'donate' && (
        <DonationForm
          user={user}
          donorDisplayName={user.name}
          hasMapsApiKey={hasMapsApiKey}
          onSuccess={(aiMatch) => {
            setAiResultBanner(aiMatch);
            setActiveTab('overview');
          }}
        />
      )}

      {activeTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Complete Donation History</h3>
          </div>
          {myDonations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No donations logged yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Food Item</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Servings</th>
                    <th className="py-3 px-4">Locality</th>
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
                      <td className="py-3 px-4 text-xs text-slate-600">{d.locality}</td>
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
          roleProfile={donorProfile}
          hasMapsApiKey={hasMapsApiKey}
        />
      )}
    </div>
  );
};
