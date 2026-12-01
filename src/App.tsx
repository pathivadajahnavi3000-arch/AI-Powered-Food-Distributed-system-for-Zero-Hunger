import React, { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { User as FirebaseUser, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Globe,
  Loader2,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AuthModal } from './components/AuthModal';
import { DonorDashboard } from './components/DonorDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EventOrganizerDashboard } from './components/EventOrganizerDashboard';
import { LandingPage } from './components/LandingPage';
import { NgoDashboard } from './components/NgoDashboard';
import { RestaurantDashboard } from './components/RestaurantDashboard';
import { auth, db } from './firebase';
import {
  BadgeRecord,
  DonationRecord,
  DonationRequestRecord,
  EventOrganizerProfile,
  EventRecord,
  IndividualDonorProfile,
  NgoProfile,
  NotificationRecord,
  PublicProfile,
  ROLE_LABELS,
  RestaurantProfile,
  RewardRecord,
  StreakRecord,
  UserProfile,
} from './types';
import { handleFirestoreError, OperationType } from './utils/firestoreError';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const hasMapsApiKey =
  MAPS_API_KEY.length > 0 && MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY';

type AppView = 'landing' | 'dashboard' | 'admin';

export function AppContent() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Auth & Profile State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Role-specific profiles
  const [donorProfile, setDonorProfile] = useState<IndividualDonorProfile | null>(null);
  const [restaurantProfile, setRestaurantProfile] = useState<RestaurantProfile | null>(null);
  const [ngoProfile, setNgoProfile] = useState<NgoProfile | null>(null);
  const [organizerProfile, setOrganizerProfile] = useState<EventOrganizerProfile | null>(null);

  // Shared & user operational data
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [availableDonations, setAvailableDonations] = useState<DonationRecord[]>([]);
  const [userDonations, setUserDonations] = useState<DonationRecord[]>([]);
  const [requests, setRequests] = useState<DonationRequestRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [reward, setReward] = useState<RewardRecord | null>(null);
  const [streak, setStreak] = useState<StreakRecord | null>(null);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  // Navigation & Modals
  const [view, setView] = useState<AppView>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  // Admin bearer token stored strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  // Case A Quota listener
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setUserProfile(null);
        setProfileLoaded(false);
        setDonorProfile(null);
        setRestaurantProfile(null);
        setNgoProfile(null);
        setOrganizerProfile(null);
        setUserDonations([]);
        setRequests([]);
        setEvents([]);
        setReward(null);
        setStreak(null);
        setBadges([]);
        setNotifications([]);
        setAdminToken(null);
        setView('landing');
      }
    });
    return () => unsub();
  }, []);

  // Public listeners (active public profiles + available surplus listings)
  useEffect(() => {
    const qProfiles = query(
      collection(db, 'publicProfiles'),
      where('accountStatus', '==', 'active')
    );
    const unsubProfiles = onSnapshot(
      qProfiles,
      (snap) => setPublicProfiles(snap.docs.map((d) => d.data() as PublicProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'publicProfiles')
    );

    const qDonations = query(
      collection(db, 'donations'),
      where('status', 'in', ['Available', 'Requested'])
    );
    const unsubDonations = onSnapshot(
      qDonations,
      (snap) => setAvailableDonations(snap.docs.map((d) => d.data() as DonationRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'donations')
    );

    return () => {
      unsubProfiles();
      unsubDonations();
    };
  }, []);

  // User document listener
  useEffect(() => {
    if (!firebaseUser) return;
    setProfileLoaded(false);
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
          setAuthModalOpen(false);
          setView((prev) => (prev === 'landing' ? 'dashboard' : prev));
        } else {
          setUserProfile(null);
        }
        setProfileLoaded(true);
      },
      (err) => {
        setProfileLoaded(true);
        handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  // Prompt onboarding automatically if signed in as non-admin without profile
  useEffect(() => {
    if (!authReady || !firebaseUser || !profileLoaded) return;
    if (adminLoginOpen || adminToken) return;
    if (firebaseUser.email?.toLowerCase() === 'pathivadajahnavi3000@gmail.com') return;
    if (!userProfile) {
      setAuthModalOpen(true);
    }
  }, [authReady, firebaseUser, profileLoaded, userProfile, adminLoginOpen, adminToken]);

  // Role-scoped & user-scoped listeners once userProfile exists
  useEffect(() => {
    if (!firebaseUser || !userProfile) return;
    const uid = firebaseUser.uid;
    const unsubs: Array<() => void> = [];

    if (userProfile.role === 'individual_donor') {
      unsubs.push(
        onSnapshot(
          doc(db, 'individualDonors', uid),
          (s) => setDonorProfile(s.exists() ? (s.data() as IndividualDonorProfile) : null),
          (err) => handleFirestoreError(err, OperationType.GET, `individualDonors/${uid}`)
        )
      );
    } else if (userProfile.role === 'restaurant') {
      unsubs.push(
        onSnapshot(
          doc(db, 'restaurants', uid),
          (s) => setRestaurantProfile(s.exists() ? (s.data() as RestaurantProfile) : null),
          (err) => handleFirestoreError(err, OperationType.GET, `restaurants/${uid}`)
        )
      );
    } else if (userProfile.role === 'ngo') {
      unsubs.push(
        onSnapshot(
          doc(db, 'ngos', uid),
          (s) => setNgoProfile(s.exists() ? (s.data() as NgoProfile) : null),
          (err) => handleFirestoreError(err, OperationType.GET, `ngos/${uid}`)
        )
      );
    } else if (userProfile.role === 'event_organizer') {
      unsubs.push(
        onSnapshot(
          doc(db, 'eventOrganizers', uid),
          (s) => setOrganizerProfile(s.exists() ? (s.data() as EventOrganizerProfile) : null),
          (err) => handleFirestoreError(err, OperationType.GET, `eventOrganizers/${uid}`)
        ),
        onSnapshot(
          query(collection(db, 'events'), where('organizerId', '==', uid)),
          (s) => setEvents(s.docs.map((d) => d.data() as EventRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'events')
        )
      );
    }

    // Own / assigned donations
    const donQuery =
      userProfile.role === 'ngo'
        ? query(collection(db, 'donations'), where('assignedNgoId', '==', uid))
        : query(collection(db, 'donations'), where('donorId', '==', uid));
    unsubs.push(
      onSnapshot(
        donQuery,
        (s) => setUserDonations(s.docs.map((d) => d.data() as DonationRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'donations')
      )
    );

    // Requests
    const reqQuery =
      userProfile.role === 'ngo'
        ? query(collection(db, 'donationRequests'), where('ngoId', '==', uid))
        : query(collection(db, 'donationRequests'), where('donorId', '==', uid));
    unsubs.push(
      onSnapshot(
        reqQuery,
        (s) => setRequests(s.docs.map((d) => d.data() as DonationRequestRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'donationRequests')
      )
    );

    // Gamification (for non-NGO donor roles)
    if (userProfile.role !== 'ngo') {
      unsubs.push(
        onSnapshot(
          doc(db, 'rewards', uid),
          (s) => setReward(s.exists() ? (s.data() as RewardRecord) : null),
          (err) => handleFirestoreError(err, OperationType.GET, `rewards/${uid}`)
        ),
        onSnapshot(
          doc(db, 'streaks', uid),
          (s) => setStreak(s.exists() ? (s.data() as StreakRecord) : null),
          (err) => handleFirestoreError(err, OperationType.GET, `streaks/${uid}`)
        ),
        onSnapshot(
          query(collection(db, 'badges'), where('uid', '==', uid)),
          (s) => setBadges(s.docs.map((d) => d.data() as BadgeRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'badges')
        )
      );
    }

    // Notifications (sorted client-side to avoid requiring a composite index)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientId', '==', uid)),
        (s) => {
          const items = s.docs.map((d) => d.data() as NotificationRecord);
          items.sort((a, b) => {
            const ta =
              typeof (a.createdAt as { toMillis?: () => number })?.toMillis === 'function'
                ? (a.createdAt as { toMillis: () => number }).toMillis()
                : 0;
            const tb =
              typeof (b.createdAt as { toMillis?: () => number })?.toMillis === 'function'
                ? (b.createdAt as { toMillis: () => number }).toMillis()
                : 0;
            return tb - ta;
          });
          setNotifications(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [firebaseUser, userProfile]);

  const mergedDonations = useMemo(() => {
    const map = new Map<string, DonationRecord>();
    for (const d of availableDonations) map.set(d.donationId, d);
    for (const d of userDonations) map.set(d.donationId, d);
    return Array.from(map.values());
  }, [availableDonations, userDonations]);

  const handleLogout = async () => {
    setAdminToken(null);
    setView('landing');
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span>Initializing AI powered Food Distributed system for Zero Hunger (Visakhapatnam)...</span>
        </div>
      </div>
    );
  }

  const needsOnboarding = Boolean(firebaseUser && profileLoaded && !userProfile);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {view === 'landing' && (
        <LandingPage
          donations={availableDonations}
          publicProfiles={publicProfiles}
          currentUser={userProfile}
          isAdminUserSignedIn={
            firebaseUser?.email?.toLowerCase() === 'pathivadajahnavi3000@gmail.com'
          }
          hasMapsApiKey={hasMapsApiKey}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
          onOpenDashboard={() => setView('dashboard')}
          onOpenAdminLogin={() => setAdminLoginOpen(true)}
        />
      )}

      {(view === 'dashboard' || view === 'admin') && (
        <div className="min-h-screen flex flex-col">
          {/* Authenticated Workspace Top Header */}
          <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setView('landing')}
                  className="flex items-center gap-2 text-left"
                >
                  <img
                    src="/src/assets/images/foodbridge_hero_seal_1795933036302.jpg"
                    alt="AI powered Food Distributed system for Zero Hunger"
                    className="w-8 h-8 rounded-lg object-cover border border-emerald-200 shrink-0"
                  />
                  <span className="font-display font-bold text-sm sm:text-base leading-tight text-slate-900">
                    AI powered <span className="text-emerald-700">Food Distributed system</span> for Zero Hunger
                  </span>
                </button>
                <span className="hidden sm:inline text-xs text-slate-400">·</span>
                <span className="hidden sm:inline text-xs font-medium text-slate-600">
                  {view === 'admin'
                    ? 'Admin Console'
                    : userProfile
                    ? ROLE_LABELS[userProfile.role]
                    : 'Visakhapatnam'}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setView('landing')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Public Home
                </button>
                {adminToken && view !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => setView('admin')}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                  >
                    Admin Console
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {view === 'admin' && adminToken && firebaseUser ? (
              <AdminDashboard
                adminUid={firebaseUser.uid}
                adminEmail={firebaseUser.email || ''}
                adminToken={adminToken}
                hasMapsApiKey={hasMapsApiKey}
                onExitAdmin={() => setView(userProfile ? 'dashboard' : 'landing')}
              />
            ) : !firebaseUser || !userProfile ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 max-w-lg mx-auto mt-10">
                <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
                <h2 className="text-base font-bold text-slate-900">
                  Protected Workspace Access
                </h2>
                <p className="text-xs text-slate-600">
                  Please sign in and complete your Visakhapatnam profile to access your role dashboard.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  Open Sign In / Onboarding
                </button>
              </div>
            ) : userProfile.accountStatus === 'suspended' ? (
              <div className="bg-red-50 border border-red-200 rounded-xl p-8 max-w-lg mx-auto mt-10 text-center space-y-3">
                <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
                <h2 className="text-base font-bold text-red-900">Account Suspended</h2>
                <p className="text-xs text-red-700">
                  Your Visakhapatnam account has been suspended by an administrator. Contact support for review.
                </p>
              </div>
            ) : userProfile.role === 'individual_donor' ? (
              <DonorDashboard
                user={userProfile}
                donorProfile={donorProfile}
                donations={mergedDonations}
                requests={requests}
                reward={reward}
                streak={streak}
                badges={badges}
                notifications={notifications}
                publicProfiles={publicProfiles}
                hasMapsApiKey={hasMapsApiKey}
              />
            ) : userProfile.role === 'restaurant' ? (
              <RestaurantDashboard
                user={userProfile}
                restaurantProfile={restaurantProfile}
                donations={mergedDonations}
                requests={requests}
                reward={reward}
                streak={streak}
                badges={badges}
                notifications={notifications}
                publicProfiles={publicProfiles}
                hasMapsApiKey={hasMapsApiKey}
              />
            ) : userProfile.role === 'ngo' ? (
              <NgoDashboard
                user={userProfile}
                ngoProfile={ngoProfile}
                donations={mergedDonations}
                myRequests={requests}
                notifications={notifications}
                hasMapsApiKey={hasMapsApiKey}
              />
            ) : (
              <EventOrganizerDashboard
                user={userProfile}
                organizerProfile={organizerProfile}
                events={events}
                donations={mergedDonations}
                requests={requests}
                reward={reward}
                streak={streak}
                badges={badges}
                notifications={notifications}
                publicProfiles={publicProfiles}
                hasMapsApiKey={hasMapsApiKey}
              />
            )}
          </main>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        firebaseUser={firebaseUser}
        needsOnboarding={needsOnboarding}
        hasMapsApiKey={hasMapsApiKey}
        initialMode={authModalMode}
        onOnboardingComplete={() => {
          setAuthModalOpen(false);
          setView('dashboard');
        }}
        onOpenAdminLogin={() => setAdminLoginOpen(true)}
      />

      <AdminLoginModal
        isOpen={adminLoginOpen}
        onClose={() => setAdminLoginOpen(false)}
        firebaseUser={firebaseUser}
        onAdminAuthenticated={(token) => {
          setAdminToken(token);
          setAdminLoginOpen(false);
          setView('admin');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      {hasMapsApiKey ? (
        <APIProvider
          apiKey={MAPS_API_KEY}
          libraries={['places', 'marker']}
          language="en"
          region="IN"
        >
          <AppContent />
        </APIProvider>
      ) : (
        <AppContent />
      )}
    </ErrorBoundary>
  );
}
