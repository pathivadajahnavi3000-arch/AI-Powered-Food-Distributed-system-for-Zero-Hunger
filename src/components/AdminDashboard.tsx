import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Eye,
  HeartHandshake,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { VIZAG_LOCALITIES } from '../data/vizagLocalities';
import { db } from '../firebase';
import {
  adminToggleAccountStatus,
  adminUpdateDonationStatus,
  adminUpdateNgoVerification,
  fetchAiDonationInsights,
} from '../services/foodBridgeService';
import {
  AdminLogRecord,
  AiInsightsResult,
  DonationRecord,
  DonationStatus,
  EventOrganizerProfile,
  FOOD_CATEGORIES,
  IndividualDonorProfile,
  NgoProfile,
  NgoVerificationStatus,
  RestaurantProfile,
  RewardRecord,
  StreakRecord,
  UserProfile,
} from '../types';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';
import { VizagMap } from './VizagMap';

interface Props {
  adminUid: string;
  adminEmail: string;
  adminToken: string;
  hasMapsApiKey: boolean;
  onExitAdmin: () => void;
}

type AdminTab =
  | 'overview'
  | 'donations'
  | 'ngos'
  | 'restaurants'
  | 'donors'
  | 'organizers'
  | 'logs';

type TimeRange = 'daily' | 'weekly' | 'monthly';

function toDateObj(ts: unknown): Date | null {
  if (!ts) return null;
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export const AdminDashboard: React.FC<Props> = ({
  adminUid,
  adminEmail,
  adminToken,
  hasMapsApiKey,
  onExitAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantProfile[]>([]);
  const [ngos, setNgos] = useState<NgoProfile[]>([]);
  const [donors, setDonors] = useState<IndividualDonorProfile[]>([]);
  const [organizers, setOrganizers] = useState<EventOrganizerProfile[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [rewards, setRewards] = useState<RewardRecord[]>([]);
  const [streaks, setStreaks] = useState<StreakRecord[]>([]);
  const [logs, setLogs] = useState<AdminLogRecord[]>([]);

  const [timeRange, setTimeRange] = useState<TimeRange>('daily');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [localityFilter, setLocalityFilter] = useState('All');
  const [inspectDonation, setInspectDonation] = useState<DonationRecord | null>(null);
  const [rejectModalNgo, setRejectModalNgo] = useState<NgoProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [aiInsights, setAiInsights] = useState<AiInsightsResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    // Verify backend bearer session on mount
    if (!adminToken) return;
    void fetch('/api/admin/verify-session', {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => {
      if (!r.ok) {
        onExitAdmin();
      }
    });
  }, [adminToken, onExitAdmin]);

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        collection(db, 'users'),
        (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      ),
      onSnapshot(
        collection(db, 'restaurants'),
        (snap) => setRestaurants(snap.docs.map((d) => d.data() as RestaurantProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'restaurants')
      ),
      onSnapshot(
        collection(db, 'ngos'),
        (snap) => setNgos(snap.docs.map((d) => d.data() as NgoProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'ngos')
      ),
      onSnapshot(
        collection(db, 'individualDonors'),
        (snap) => setDonors(snap.docs.map((d) => d.data() as IndividualDonorProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'individualDonors')
      ),
      onSnapshot(
        collection(db, 'eventOrganizers'),
        (snap) => setOrganizers(snap.docs.map((d) => d.data() as EventOrganizerProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'eventOrganizers')
      ),
      onSnapshot(
        collection(db, 'donations'),
        (snap) => setDonations(snap.docs.map((d) => d.data() as DonationRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'donations')
      ),
      onSnapshot(
        collection(db, 'rewards'),
        (snap) => setRewards(snap.docs.map((d) => d.data() as RewardRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'rewards')
      ),
      onSnapshot(
        collection(db, 'streaks'),
        (snap) => setStreaks(snap.docs.map((d) => d.data() as StreakRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'streaks')
      ),
      onSnapshot(
        query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc')),
        (snap) => setLogs(snap.docs.map((d) => d.data() as AdminLogRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'adminLogs')
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const kpis = useMemo(() => {
    const completed = donations.filter((d) => d.status === 'Distributed');
    const active = donations.filter((d) =>
      ['Available', 'Requested', 'Accepted', 'Ready for Pickup', 'Collected'].includes(d.status)
    );
    const cancelled = donations.filter((d) => d.status === 'Cancelled');
    const totalMealsDonated = donations
      .filter((d) => d.status !== 'Cancelled')
      .reduce((acc, d) => acc + (d.servings || 0), 0);
    const pendingNgos = ngos.filter((n) => n.verificationStatus === 'pending').length;
    const completionRate =
      donations.length > 0 ? Math.round((completed.length / donations.length) * 100) : 0;
    const activeStreaksCount = streaks.filter((s) => s.currentStreak > 0).length;
    const gamificationRate =
      rewards.length > 0 ? Math.round((activeStreaksCount / rewards.length) * 100) : 0;

    return {
      totalUsers: users.length,
      totalRestaurants: restaurants.length,
      totalNgos: ngos.length,
      totalDonors: donors.length,
      totalOrganizers: organizers.length,
      totalDonations: donations.length,
      totalMealsDonated,
      totalCompleted: completed.length,
      pendingNgos,
      activeDonations: active.length,
      cancelledDonations: cancelled.length,
      completionRate,
      gamificationRate,
    };
  }, [users, restaurants, ngos, donors, organizers, donations, rewards, streaks]);

  const timeSeriesData = useMemo(() => {
    const buckets = new Map<string, { label: string; donations: number; meals: number }>();
    for (const d of donations) {
      const dt = toDateObj(d.createdAt) || new Date();
      let key = '';
      if (timeRange === 'daily') {
        key = dt.toISOString().slice(0, 10);
      } else if (timeRange === 'weekly') {
        const day = dt.getUTCDay();
        const monday = new Date(dt);
        monday.setUTCDate(dt.getUTCDate() - ((day + 6) % 7));
        key = `Wk ${monday.toISOString().slice(5, 10)}`;
      } else {
        key = dt.toISOString().slice(0, 7);
      }
      const prev = buckets.get(key) || { label: key, donations: 0, meals: 0 };
      prev.donations += 1;
      prev.meals += d.servings || 0;
      buckets.set(key, prev);
    }
    return Array.from(buckets.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [donations, timeRange]);

  const localityChartData = useMemo(() => {
    const map = new Map<string, { locality: string; meals: number; donations: number }>();
    for (const d of donations) {
      const prev = map.get(d.locality) || { locality: d.locality, meals: 0, donations: 0 };
      prev.donations += 1;
      prev.meals += d.servings || 0;
      map.set(d.locality, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => b.meals - a.meals)
      .slice(0, 8);
  }, [donations]);

  const filteredDonations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return donations
      .filter((d) => (statusFilter === 'All' ? true : d.status === statusFilter))
      .filter((d) => (categoryFilter === 'All' ? true : d.category === categoryFilter))
      .filter((d) => (localityFilter === 'All' ? true : d.locality === localityFilter))
      .filter((d) => {
        if (!q) return true;
        return (
          d.foodName.toLowerCase().includes(q) ||
          d.donorName.toLowerCase().includes(q) ||
          d.donationId.toLowerCase().includes(q) ||
          (d.assignedNgoName || '').toLowerCase().includes(q)
        );
      });
  }, [donations, searchTerm, statusFilter, categoryFilter, localityFilter]);

  const userById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const handleNgoDecision = async (
    ngo: NgoProfile,
    status: NgoVerificationStatus,
    reason?: string
  ) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyId(ngo.uid);
    try {
      await adminUpdateNgoVerification({
        adminId: adminUid,
        adminEmail,
        ngoId: ngo.uid,
        ngoName: ngo.organizationName,
        status,
        rejectionReason: reason,
      });
      setActionSuccess(`Updated ${ngo.organizationName} verification status to ${status}.`);
      setRejectModalNgo(null);
      setRejectReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update NGO status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAccount = async (uid: string, nextStatus: 'active' | 'suspended') => {
    const targetUser = userById.get(uid);
    if (!targetUser) return;
    setActionError(null);
    setActionSuccess(null);
    setBusyId(uid);
    try {
      await adminToggleAccountStatus({
        adminId: adminUid,
        adminEmail,
        user: targetUser,
        nextStatus,
      });
      setActionSuccess(`Account for ${targetUser.name} is now ${nextStatus}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update account status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOverrideDonationStatus = async (don: DonationRecord, nextStatus: DonationStatus) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyId(don.donationId);
    try {
      await adminUpdateDonationStatus({
        adminId: adminUid,
        adminEmail,
        donation: don,
        nextStatus,
      });
      setActionSuccess(`Donation "${don.foodName}" updated to ${nextStatus}.`);
      setInspectDonation(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update donation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateAiInsights = async () => {
    setActionError(null);
    setAiLoading(true);
    try {
      const res = await fetchAiDonationInsights(donations);
      setAiInsights(res);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to generate AI insights.');
    } finally {
      setAiLoading(false);
    }
  };

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Overview & Analytics' },
    { id: 'donations', label: `Donations (${donations.length})` },
    { id: 'ngos', label: `NGOs (${ngos.length})` },
    { id: 'restaurants', label: `Restaurants (${restaurants.length})` },
    { id: 'donors', label: `Individual Donors (${donors.length})` },
    { id: 'organizers', label: `Event Organizers (${organizers.length})` },
    { id: 'logs', label: `Audit Logs (${logs.length})` },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Top Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Visakhapatnam Command & Moderation Center · {adminEmail}
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">
              AI powered Food Distributed system for Zero Hunger – Admin Console
            </h1>
          </div>
          <button
            type="button"
            onClick={onExitAdmin}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Exit Admin View
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* OVERVIEW & ANALYTICS TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 11 Monitoring KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3.5">
            {[
              { label: 'Registered Users', value: kpis.totalUsers, icon: Users },
              { label: 'Restaurants', value: kpis.totalRestaurants, icon: Store },
              { label: 'Registered NGOs', value: kpis.totalNgos, icon: Building2 },
              { label: 'Individual Donors', value: kpis.totalDonors, icon: HeartHandshake },
              { label: 'Event Organizers', value: kpis.totalOrganizers, icon: Calendar },
              { label: 'Food Donations', value: kpis.totalDonations, icon: ClipboardList },
              { label: 'Meals Donated', value: kpis.totalMealsDonated, accent: 'text-emerald-700' },
              { label: 'Completed Rescues', value: kpis.totalCompleted, accent: 'text-emerald-700' },
              { label: 'Pending NGOs', value: kpis.pendingNgos, accent: 'text-amber-700' },
              { label: 'Active Listings', value: kpis.activeDonations, accent: 'text-orange-600' },
              { label: 'Cancelled', value: kpis.cancelledDonations, accent: 'text-slate-600' },
              { label: 'Completion Rate', value: `${kpis.completionRate}%`, accent: 'text-emerald-700' },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
                <p
                  className={`text-2xl font-bold mt-1.5 font-mono-num tabular-nums ${
                    item.accent || 'text-slate-900'
                  }`}
                >
                  {typeof item.value === 'number'
                    ? item.value.toLocaleString('en-IN')
                    : item.value}
                </p>
              </div>
            ))}
          </div>

          {/* Pending NGO Quick Alert */}
          {kpis.pendingNgos > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-950">
                <strong>{kpis.pendingNgos} Visakhapatnam NGO(s)</strong> are awaiting verification review before they can claim food.
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('ngos')}
                className="px-3.5 py-1.5 bg-amber-700 text-white text-xs font-semibold rounded-lg hover:bg-amber-800 whitespace-nowrap"
              >
                Review Pending NGOs
              </button>
            </div>
          )}

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-emerald-700" />
                    Donations & Meals Trend
                  </h3>
                  <p className="text-xs text-slate-500">Visakhapatnam surplus flow over time</p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['daily', 'weekly', 'monthly'] as TimeRange[]).map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => setTimeRange(tr)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md capitalize ${
                        timeRange === tr
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>

              {timeSeriesData.length === 0 ? (
                <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                  No donation time-series data recorded yet.
                </div>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={timeSeriesData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="meals"
                        name="Meals"
                        stroke="#15803d"
                        fill="#dcfce7"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Area-Wise Distribution in Visakhapatnam
                </h3>
                <p className="text-xs text-slate-500">
                  Top localities by servings donated · Gamification streak participation: {kpis.gamificationRate}%
                </p>
              </div>
              {localityChartData.length === 0 ? (
                <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                  Locality distribution chart will populate after the first Visakhapatnam donation.
                </div>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={localityChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="locality" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="meals" name="Meals" fill="#ea580c" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* AI Donation Insights Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-600" />
                  AI Operations Insights (Visakhapatnam)
                </h3>
                <p className="text-xs text-slate-500">
                  Server-side Gemini analysis of real donation corridors, expiry peaks, and NGO coverage gaps
                </p>
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleGenerateAiInsights()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Generate AI Insights
              </button>
            </div>

            {aiInsights && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-3 text-xs">
                <p className="text-sm font-bold text-slate-900">{aiInsights.headline}</p>
                <p className="text-slate-700">{aiInsights.peakPatterns}</p>
                {aiInsights.topLocalities.length > 0 && (
                  <p className="text-slate-800">
                    <strong>Active Corridors:</strong> {aiInsights.topLocalities.join(', ')}
                  </p>
                )}
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  {aiInsights.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  {aiInsights.safetyComplianceNote}
                </p>
              </div>
            )}
          </div>

          <VizagMap
            donations={donations}
            ngos={ngos}
            hasMapsApiKey={hasMapsApiKey}
            heightClass="h-80"
          />
        </div>
      )}

      {/* CENTRALIZED DONATION MONITORING TAB */}
      {activeTab === 'donations' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search ID, food, donor, NGO..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Statuses</option>
              {['Available', 'Requested', 'Accepted', 'Ready for Pickup', 'Collected', 'Distributed', 'Expired', 'Cancelled'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Categories</option>
              {FOOD_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Vizag Localities</option>
              {VIZAG_LOCALITIES.map((l) => (
                <option key={l.name} value={l.name}>{l.name}</option>
              ))}
            </select>
          </div>

          {filteredDonations.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No donation records match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-3 px-3">ID</th>
                    <th className="py-3 px-3">Donor</th>
                    <th className="py-3 px-3">Food & Category</th>
                    <th className="py-3 px-3 text-right">Servings</th>
                    <th className="py-3 px-3">Locality</th>
                    <th className="py-3 px-3">Expiry</th>
                    <th className="py-3 px-3">Assigned NGO</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDonations.map((d) => (
                    <tr key={d.donationId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono-num text-[11px] text-slate-500">
                        {d.donationId.slice(0, 12)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{d.donorName}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900 block">{d.foodName}</span>
                        <span className="text-slate-500">{d.category}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-semibold">
                        {d.servings}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{d.locality}</td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-600">
                        {d.expiresAt.replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{d.assignedNgoName || '—'}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{d.status}</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectDonation(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-white text-slate-700 font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* NGO MANAGEMENT TAB */}
      {activeTab === 'ngos' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              NGO Registration & Verification Queue (Visakhapatnam)
            </h3>
          </div>
          {ngos.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No NGOs registered yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ngos.map((ngo) => (
                <div
                  key={ngo.uid}
                  className="p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono-num text-slate-500">Reg: {ngo.registrationNumber}</span>
                      <span>·</span>
                      <span className="text-slate-600">{ngo.locality}, Visakhapatnam</span>
                      <span>·</span>
                      <strong
                        className={
                          ngo.verificationStatus === 'verified'
                            ? 'text-emerald-700'
                            : ngo.verificationStatus === 'pending'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {ngo.verificationStatus.toUpperCase()}
                      </strong>
                    </div>
                    <h4 className="text-base font-bold text-slate-900">{ngo.organizationName}</h4>
                    <p className="text-xs text-slate-600">
                      Capacity: {ngo.capacityMealsPerDay} meals/day · Distributed: {ngo.totalDistributed} ({ngo.totalMealsDistributed} meals) · Vehicle: {ngo.vehicleAvailable ? 'Yes' : 'No'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Categories: {ngo.acceptedCategories.join(', ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {ngo.verificationStatus !== 'verified' && (
                      <button
                        type="button"
                        disabled={busyId === ngo.uid}
                        onClick={() => void handleNgoDecision(ngo, 'verified')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verify & Approve
                      </button>
                    )}
                    {ngo.verificationStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === ngo.uid}
                        onClick={() => setRejectModalNgo(ngo)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    )}
                    {ngo.verificationStatus === 'verified' && (
                      <button
                        type="button"
                        disabled={busyId === ngo.uid}
                        onClick={() => void handleNgoDecision(ngo, 'suspended', 'Suspended by Admin')}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                      >
                        Suspend NGO
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RESTAURANTS MANAGEMENT TAB */}
      {activeTab === 'restaurants' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Registered Visakhapatnam Restaurants</h3>
          </div>
          {restaurants.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No restaurants registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-3 px-4">Restaurant</th>
                    <th className="py-3 px-4">Locality</th>
                    <th className="py-3 px-4 text-right">Donations</th>
                    <th className="py-3 px-4 text-right">Meals</th>
                    <th className="py-3 px-4 text-right">Points</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {restaurants.map((r) => (
                    <tr key={r.uid}>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">{r.businessName}</span>
                        <span className="text-slate-500">{r.cuisineType}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{r.locality}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{r.totalDonations}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{r.totalMeals}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700">{r.points}</td>
                      <td className="py-3 px-4 font-semibold uppercase">{r.accountStatus}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === r.uid}
                          onClick={() =>
                            void handleToggleAccount(
                              r.uid,
                              r.accountStatus === 'active' ? 'suspended' : 'active'
                            )
                          }
                          className="px-3 py-1 border border-slate-300 rounded-md hover:bg-slate-50 font-medium"
                        >
                          {r.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* INDIVIDUAL DONORS TAB */}
      {activeTab === 'donors' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Individual Donors in Visakhapatnam</h3>
          </div>
          {donors.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No individual donors registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-3 px-4">Donor</th>
                    <th className="py-3 px-4">Locality</th>
                    <th className="py-3 px-4 text-right">Donations</th>
                    <th className="py-3 px-4 text-right">Meals</th>
                    <th className="py-3 px-4 text-right">Points</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {donors.map((d) => (
                    <tr key={d.uid}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{d.displayName}</td>
                      <td className="py-3 px-4 text-slate-600">{d.locality}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{d.totalDonations}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{d.totalMeals}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700">{d.points}</td>
                      <td className="py-3 px-4 font-semibold uppercase">{d.accountStatus}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === d.uid}
                          onClick={() =>
                            void handleToggleAccount(
                              d.uid,
                              d.accountStatus === 'active' ? 'suspended' : 'active'
                            )
                          }
                          className="px-3 py-1 border border-slate-300 rounded-md hover:bg-slate-50 font-medium"
                        >
                          {d.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* EVENT ORGANIZERS TAB */}
      {activeTab === 'organizers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Event Organizers in Visakhapatnam</h3>
          </div>
          {organizers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No event organizers registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-3 px-4">Organization</th>
                    <th className="py-3 px-4">Locality</th>
                    <th className="py-3 px-4 text-right">Events</th>
                    <th className="py-3 px-4 text-right">Donations</th>
                    <th className="py-3 px-4 text-right">Meals</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {organizers.map((o) => (
                    <tr key={o.uid}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{o.organizationName}</td>
                      <td className="py-3 px-4 text-slate-600">{o.locality}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{o.totalEvents}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{o.totalDonations}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{o.totalMeals}</td>
                      <td className="py-3 px-4 font-semibold uppercase">{o.accountStatus}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === o.uid}
                          onClick={() =>
                            void handleToggleAccount(
                              o.uid,
                              o.accountStatus === 'active' ? 'suspended' : 'active'
                            )
                          }
                          className="px-3 py-1 border border-slate-300 rounded-md hover:bg-slate-50 font-medium"
                        >
                          {o.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ADMIN AUDIT LOGS TAB */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Immutable Admin Audit Logs</h3>
          </div>
          {logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No admin moderation actions logged yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {logs.map((log) => {
                const dt = toDateObj(log.createdAt);
                return (
                  <div key={log.logId} className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono-num font-bold text-emerald-800">{log.action}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="text-slate-600">{log.targetType}: {log.targetId}</span>
                      <p className="text-slate-700 mt-0.5">{log.details}</p>
                    </div>
                    <div className="text-right text-slate-500 font-mono-num">
                      <span className="block">{log.adminEmail}</span>
                      <span>{dt ? dt.toLocaleString('en-IN') : ''}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* INSPECT DONATION MODAL */}
      {inspectDonation && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono-num text-slate-500">{inspectDonation.donationId}</p>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {inspectDonation.foodName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectDonation(null)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs text-slate-700 space-y-1.5 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <p><strong>Donor:</strong> {inspectDonation.donorName} ({inspectDonation.donorRole})</p>
              <p><strong>Category:</strong> {inspectDonation.category}</p>
              <p><strong>Quantity:</strong> {inspectDonation.quantityDescription} ({inspectDonation.servings} servings)</p>
              <p><strong>Locality:</strong> {inspectDonation.locality}, Visakhapatnam ({inspectDonation.locationSource})</p>
              <p><strong>Prepared:</strong> {inspectDonation.preparedAt.replace('T', ' ')}</p>
              <p><strong>Expires:</strong> {inspectDonation.expiresAt.replace('T', ' ')}</p>
              <p><strong>Assigned NGO:</strong> {inspectDonation.assignedNgoName || 'Unassigned'}</p>
              <p><strong>Description:</strong> {inspectDonation.description}</p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800">Admin Status Moderation</p>
              <div className="flex flex-wrap gap-2">
                {(['Available', 'Expired', 'Cancelled'] as DonationStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busyId === inspectDonation.donationId || inspectDonation.status === st}
                    onClick={() => void handleOverrideDonationStatus(inspectDonation, st)}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                  >
                    Mark {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REJECT NGO MODAL */}
      {rejectModalNgo && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Reject NGO Verification: {rejectModalNgo.organizationName}
            </h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide reason for rejection (e.g., invalid registration certificate or outside Visakhapatnam)..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModalNgo(null);
                  setRejectReason('');
                }}
                className="px-4 py-2 text-xs border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectModalNgo.uid}
                onClick={() =>
                  void handleNgoDecision(
                    rejectModalNgo,
                    'rejected',
                    rejectReason || 'Verification criteria not met.'
                  )
                }
                className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
