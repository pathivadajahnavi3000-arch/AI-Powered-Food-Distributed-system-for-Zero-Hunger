import React, { useMemo } from 'react';
import {
  ArrowRight,
  Clock,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  Utensils,
} from 'lucide-react';
import { VIZAG_LOCALITIES } from '../data/vizagLocalities';
import { DonationRecord, PublicProfile, UserProfile } from '../types';
import { LeaderboardView } from './LeaderboardView';
import { VizagMap } from './VizagMap';

interface Props {
  donations: DonationRecord[];
  publicProfiles: PublicProfile[];
  currentUser: UserProfile | null;
  isAdminUserSignedIn?: boolean;
  hasMapsApiKey: boolean;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenDashboard: () => void;
  onOpenAdminLogin: () => void;
}

export const LandingPage: React.FC<Props> = ({
  donations,
  publicProfiles,
  currentUser,
  isAdminUserSignedIn = false,
  hasMapsApiKey,
  onOpenAuth,
  onOpenDashboard,
  onOpenAdminLogin,
}) => {
  const stats = useMemo(() => {
    const activeListings = donations.filter(
      (d) => d.status === 'Available' || d.status === 'Requested'
    );
    const verifiedMeals = publicProfiles
      .filter((p) => p.role !== 'ngo')
      .reduce((sum, p) => sum + (p.totalMeals || 0), 0);
    const totalRescues = publicProfiles
      .filter((p) => p.role !== 'ngo')
      .reduce((sum, p) => sum + (p.totalDonations || 0), 0);
    const verifiedNgos = publicProfiles.filter(
      (p) => p.role === 'ngo' && p.ngoVerified
    ).length;

    return {
      activeCount: activeListings.length,
      verifiedMeals,
      totalRescues,
      verifiedNgos,
      activeListings,
    };
  }, [donations, publicProfiles]);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar: strictly 3 zones */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/src/assets/images/foodbridge_hero_seal_1795933036302.jpg"
              alt="AI powered Food Distributed system for Zero Hunger Emblem"
              className="w-8 h-8 rounded-lg object-cover border border-emerald-200 shrink-0"
            />
            <span className="font-display font-bold text-sm lg:text-base tracking-tight leading-tight text-slate-900 truncate sm:whitespace-normal">
              AI powered <span className="text-emerald-700">Food Distributed system</span> for Zero Hunger
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 shrink-0 whitespace-nowrap">
            <a href="#how-it-works" className="hover:text-emerald-700 transition-colors">
              How It Works
            </a>
            <a href="#live-donations" className="hover:text-emerald-700 transition-colors">
              Live Impact
            </a>
            <a href="#leaderboard" className="hover:text-emerald-700 transition-colors">
              Leaderboard
            </a>
            <a href="#vizag-coverage" className="hover:text-emerald-700 transition-colors">
              Vizag Coverage
            </a>
          </nav>

          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : isAdminUserSignedIn ? (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Portal
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 text-white text-sm font-semibold rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap"
              >
                Sign In / Join
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-600" />
                Visakhapatnam, Andhra Pradesh · Zero Hunger Network
              </p>

              <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-950 tracking-tight leading-[1.12]">
                Share Food. Save Lives. Build a Hunger-Free Community.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                AI powered Food Distributed system for Zero Hunger connects Visakhapatnam restaurants, households, and event organizers with verified local NGOs using AI dispatch matching to rescue surplus meals before they go to waste.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {currentUser ? (
                  <button
                    type="button"
                    onClick={onOpenDashboard}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-orange-600 text-white text-sm font-semibold rounded-xl hover:bg-orange-700 transition-colors shadow-sm"
                  >
                    Go to Your Workspace
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-orange-600 text-white text-sm font-semibold rounded-xl hover:bg-orange-700 transition-colors shadow-sm"
                    >
                      Donate Surplus Food
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="px-5 py-3 border border-slate-300 text-slate-800 text-sm font-semibold rounded-xl hover:bg-slate-50 transition-colors"
                    >
                      NGO & Partner Sign In
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-100">
                <img
                  src="/src/assets/images/hero_vizag_foodbridge_1795933036850.jpg"
                  alt="Prepared surplus meals packed hygienically for community distribution in Visakhapatnam"
                  className="w-full h-[340px] sm:h-[400px] object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Live Impact Strip directly below hero */}
        <section className="border-y border-slate-200 bg-emerald-900 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-emerald-200 font-medium">Meals Distributed in Vizag</p>
              <p className="text-3xl font-bold font-mono-num tabular-nums mt-1">
                {stats.verifiedMeals.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-200 font-medium">Completed Rescues</p>
              <p className="text-3xl font-bold font-mono-num tabular-nums mt-1">
                {stats.totalRescues.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-200 font-medium">Verified Vizag NGOs</p>
              <p className="text-3xl font-bold font-mono-num tabular-nums mt-1">
                {stats.verifiedNgos.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-200 font-medium">Active Food Listings Now</p>
              <p className="text-3xl font-bold font-mono-num tabular-nums text-orange-300 mt-1">
                {stats.activeCount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                <img
                  src="/src/assets/images/restaurant_surplus_kitchen_1795933036744.jpg"
                  alt="Commercial restaurant kitchen staging fresh surplus food trays"
                  className="w-full h-72 object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
                  Built Exclusively for Visakhapatnam
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                  From Kitchen Surplus to Verified Community Distribution
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <Utensils className="w-5 h-5 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">1. Post Surplus</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Donors, restaurants, and events log food category, servings, prep time, and expiry in Visakhapatnam.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <Sparkles className="w-5 h-5 text-orange-600" />
                  <h3 className="text-sm font-bold text-slate-900">2. AI NGO Dispatch</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Our AI engine ranks verified nearby Visakhapatnam NGOs by capacity, food fit, and urgency.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <Truck className="w-5 h-5 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">3. Rescue & Rewards</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Verified NGOs inspect, collect, and distribute meals—unlocking milestone points, badges, and streaks.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Participant Roles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: HeartHandshake,
                title: 'Individual Donors',
                desc: 'Share wholesome home or family surplus and build daily zero-hunger streaks.',
              },
              {
                icon: Store,
                title: 'Restaurants & Caterers',
                desc: 'Turn end-of-service buffet and kitchen surplus into tracked community impact.',
              },
              {
                icon: ShieldCheck,
                title: 'Verified NGOs',
                desc: 'Admin-verified Visakhapatnam charities claim, collect, and log meal distribution.',
              },
              {
                icon: Clock,
                title: 'Event Organizers',
                desc: 'Pre-register weddings, campus fests, and summits for rapid post-event pickup.',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="p-5 rounded-xl border border-slate-200 bg-white space-y-2"
              >
                <card.icon className="w-5 h-5 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Live Available Donations + Vizag Map */}
        <section id="live-donations" className="bg-slate-50 border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Real-Time Surplus Feed
                </p>
                <h2 className="text-2xl font-bold text-slate-900 mt-1">
                  Available Food Donations in Visakhapatnam
                </h2>
              </div>
              {!currentUser && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                >
                  Register as NGO or Donor
                </button>
              )}
            </div>

            {stats.activeListings.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                <Utensils className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  No surplus food listings active right now
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  The Visakhapatnam database starts completely fresh. Be the first local restaurant, household, or event organizer to post surplus meals!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {stats.activeListings.slice(0, 6).map((d) => (
                  <div
                    key={d.donationId}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-2"
                  >
                    <p className="text-xs text-emerald-700 font-semibold">
                      {d.locality}, Visakhapatnam · {d.category}
                    </p>
                    <h3 className="text-base font-bold text-slate-900">{d.foodName}</h3>
                    <p className="text-xs text-slate-600">
                      {d.servings} meals · {d.quantityDescription} · By {d.donorName}
                    </p>
                    <p className="text-xs font-mono-num text-slate-500">
                      Expires: {d.expiresAt.replace('T', ' ')}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div id="vizag-coverage" className="space-y-4 pt-4">
              <VizagMap
                donations={stats.activeListings}
                hasMapsApiKey={hasMapsApiKey}
                heightClass="h-80"
              />
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-slate-800 mb-2">
                  Authorized Visakhapatnam Service Corridors ({VIZAG_LOCALITIES.length} Localities)
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {VIZAG_LOCALITIES.map((l) => l.name).join(' · ')}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Public Leaderboard */}
        <section id="leaderboard" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <LeaderboardView
            profiles={publicProfiles}
            currentUserId={currentUser?.uid}
          />
        </section>
      </main>

      {/* Quiet Footer with Separate Admin Portal Entry */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <p className="font-semibold text-slate-800">
              AI powered Food Distributed system for Zero Hunger
            </p>
            <p className="mt-0.5">
              Operating exclusively in Visakhapatnam, Andhra Pradesh, India.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="text-xs font-semibold text-slate-600 hover:text-emerald-700 underline"
            >
              Admin Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
