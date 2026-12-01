import React, { useState } from 'react';
import {
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { completeUserOnboarding } from '../services/foodBridgeService';
import { FOOD_CATEGORIES, ROLE_LABELS, UserRole } from '../types';
import { VizagAddressPicker, VizagLocationValue } from './VizagAddressPicker';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: FirebaseUser | null;
  needsOnboarding: boolean;
  hasMapsApiKey: boolean;
  initialMode?: 'login' | 'register';
  onOnboardingComplete: () => void;
  onOpenAdminLogin?: () => void;
}

const PUBLIC_ROLES: UserRole[] = [
  'individual_donor',
  'restaurant',
  'ngo',
  'event_organizer',
];

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : 'Authentication failed.';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in the Firebase Console yet. Please use "Continue with Google" below, or enable Email/Password provider in Firebase Authentication settings.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please switch to Sign In.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completion.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and retry.';
    default:
      return msg;
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  firebaseUser,
  needsOnboarding,
  hasMapsApiKey,
  initialMode = 'login',
  onOnboardingComplete,
  onOpenAdminLogin,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Onboarding profile state
  const [name, setName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('individual_donor');
  const [locationVal, setLocationVal] = useState<VizagLocationValue>({
    locality: '',
    address: '',
    locationSource: 'manual_locality',
  });

  // Role-specific fields
  const [businessName, setBusinessName] = useState('');
  const [cuisineType, setCuisineType] = useState('South Indian & Multi-Cuisine');
  const [fssaiNumber, setFssaiNumber] = useState('');
  const [operatingHours, setOperatingHours] = useState('9:00 AM - 11:00 PM');

  const [organizationName, setOrganizationName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [capacityMealsPerDay, setCapacityMealsPerDay] = useState(150);
  const [acceptedCategories, setAcceptedCategories] = useState<string[]>([
    'Cooked Meals',
    'Vegetarian',
  ]);
  const [vehicleAvailable, setVehicleAvailable] = useState(true);

  const [preferredPickupWindow, setPreferredPickupWindow] = useState('Evening (6 PM - 10 PM)');
  const [eventTypes, setEventTypes] = useState('Weddings, Corporate & Community Events');

  if (!isOpen) return null;

  const isUnverifiedEmailUser = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const showOnboardingForm = Boolean(firebaseUser && firebaseUser.emailVerified && needsOnboarding);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setVerifyNotice(null);
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.displayName && !name) {
        setName(cred.user.displayName);
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setVerifyNotice(null);
    if (!email.trim() || password.length < 6) {
      setAuthError('Please enter a valid email and a password of at least 6 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await sendEmailVerification(cred.user);
        setVerifyNotice(
          'Verification email sent! Please click the link in your inbox, then click "Refresh Verification Status" below.'
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyNotice('A new verification link has been sent to your email address.');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (!auth.currentUser.emailVerified) {
        setAuthError('Email is still not verified. Please open the verification link in your inbox first.');
      } else {
        setVerifyNotice('Email verified! Please complete your Visakhapatnam profile below.');
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const toggleNgoCategory = (cat: string) => {
    setAcceptedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setAuthError(null);

    if (!name.trim() || name.trim().length < 2) {
      setAuthError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!phone.trim() || phone.trim().length < 8) {
      setAuthError('Please enter a valid contact phone number.');
      return;
    }
    if (!locationVal.locality) {
      setAuthError('Please select your Visakhapatnam locality.');
      return;
    }
    if (!locationVal.address || locationVal.address.trim().length < 4) {
      setAuthError('Please enter your street address / landmark in Visakhapatnam.');
      return;
    }
    if (role === 'restaurant' && !businessName.trim()) {
      setAuthError('Please enter your restaurant business name.');
      return;
    }
    if ((role === 'ngo' || role === 'event_organizer') && !organizationName.trim()) {
      setAuthError(
        role === 'ngo' ? 'Please enter your NGO organization name.' : 'Please enter your organization or event brand name.'
      );
      return;
    }
    if (role === 'ngo' && !registrationNumber.trim()) {
      setAuthError('Please enter your NGO registration number.');
      return;
    }

    setAuthBusy(true);
    try {
      await completeUserOnboarding({
        uid: firebaseUser.uid,
        name: name.trim(),
        email: firebaseUser.email || email.trim(),
        phone: phone.trim(),
        role,
        locality: locationVal.locality,
        address: locationVal.address.trim(),
        locationSource: locationVal.locationSource,
        placeId: locationVal.placeId,
        verifiedLat: locationVal.verifiedLat,
        verifiedLng: locationVal.verifiedLng,
        businessName: businessName.trim(),
        cuisineType: cuisineType.trim(),
        fssaiNumber: fssaiNumber.trim(),
        operatingHours: operatingHours.trim(),
        organizationName: organizationName.trim(),
        registrationNumber: registrationNumber.trim(),
        capacityMealsPerDay,
        acceptedCategories:
          acceptedCategories.length > 0 ? acceptedCategories : ['Cooked Meals'],
        vehicleAvailable,
        preferredPickupWindow: preferredPickupWindow.trim(),
        eventTypes: eventTypes.trim(),
      });
      onOnboardingComplete();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save registration.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-2xl my-8 overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              Visakhapatnam Food Rescue Network
            </p>
            <h2 className="text-lg font-bold text-slate-900">
              {showOnboardingForm
                ? 'Complete Your Visakhapatnam Profile'
                : isUnverifiedEmailUser
                ? 'Verify Your Email Address'
                : mode === 'login'
                ? 'Sign In to AI powered Food Distributed system for Zero Hunger'
                : 'Create Your Zero Hunger Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {verifyNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{verifyNotice}</span>
            </div>
          )}

          {/* STEP A: Unauthenticated Sign-In / Registration */}
          {!firebaseUser && (
            <div className="space-y-5">
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setAuthError(null);
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setAuthError(null);
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Register New Account
                </button>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-2.5 px-4 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2.5 shadow-sm transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                Continue with Google (Instant Verification)
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="px-3 text-[11px] text-slate-400 uppercase tracking-wider">
                  or with email
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 px-4 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'login' ? 'Sign In with Email' : 'Create Account & Verify Email'}
                </button>
              </form>

              {onOpenAdminLogin && (
                <div className="pt-2 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminLogin();
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-emerald-700 underline"
                  >
                    Administrator? Open Admin Portal
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP B: Email Verification Gate */}
          {isUnverifiedEmailUser && firebaseUser && (
            <div className="space-y-4 text-center py-4">
              <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                <Mail className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Verify {firebaseUser.email}
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  Verified email accounts are required before submitting donations or NGO pickup requests. Open the verification email we sent, then click Refresh below.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleRefreshVerification()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${authBusy ? 'animate-spin' : ''}`} />
                  Refresh Verification Status
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleResendVerification()}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
                >
                  Resend Verification Email
                </button>
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="px-4 py-2 text-xs text-slate-500 hover:text-slate-800"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {/* STEP C: Role & Visakhapatnam Onboarding */}
          {showOnboardingForm && firebaseUser && (
            <form onSubmit={handleCompleteOnboarding} className="space-y-5">
              {firebaseUser.email?.toLowerCase() === 'pathivadajahnavi3000@gmail.com' &&
                onOpenAdminLogin && (
                  <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-orange-950">
                      <p className="font-semibold">Administrator Account Detected</p>
                      <p className="mt-0.5">
                        If you want to manage NGOs, donors, and analytics, open the Admin Console directly instead of creating a donor profile.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminLogin();
                      }}
                      className="px-4 py-2 bg-orange-600 text-white text-xs font-semibold rounded-lg hover:bg-orange-700 whitespace-nowrap"
                    >
                      Open Admin Portal
                    </button>
                  </div>
                )}

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Signed in as <strong>{firebaseUser.email}</strong>. AI powered Food Distributed system for Zero Hunger operates exclusively in Visakhapatnam, Andhra Pradesh.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="text-xs font-medium text-emerald-800 underline shrink-0"
                >
                  Switch Account
                </button>
              </div>

              {/* Role Picker (Only 4 public roles — Admin is strictly isolated) */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-2">
                  Select Your Role *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PUBLIC_ROLES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                        role === r
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {ROLE_LABELS[r]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Person Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={120}
                    placeholder="e.g., Sai Kiran"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile / Contact Number *
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    maxLength={20}
                    placeholder="+91 98480 00000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
              </div>

              {/* Role-Specific Fields */}
              {role === 'individual_donor' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Pickup Window
                  </label>
                  <input
                    type="text"
                    value={preferredPickupWindow}
                    onChange={(e) => setPreferredPickupWindow(e.target.value)}
                    maxLength={80}
                    placeholder="e.g., Evening 7 PM - 10 PM"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {role === 'restaurant' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Restaurant / Kitchen Name *
                    </label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      required
                      maxLength={140}
                      placeholder="e.g., Vizag Coastal Kitchen"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Cuisine Type
                    </label>
                    <input
                      type="text"
                      value={cuisineType}
                      onChange={(e) => setCuisineType(e.target.value)}
                      maxLength={80}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      FSSAI License Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={fssaiNumber}
                      onChange={(e) => setFssaiNumber(e.target.value)}
                      maxLength={40}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Operating Hours
                    </label>
                    <input
                      type="text"
                      value={operatingHours}
                      onChange={(e) => setOperatingHours(e.target.value)}
                      maxLength={80}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {role === 'ngo' && (
                <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        NGO Organization Name *
                      </label>
                      <input
                        type="text"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        required
                        maxLength={160}
                        placeholder="e.g., Vizag Seva Foundation"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Registration No. *
                      </label>
                      <input
                        type="text"
                        value={registrationNumber}
                        onChange={(e) => setRegistrationNumber(e.target.value)}
                        required
                        maxLength={60}
                        placeholder="AP-VSP-2026-01"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono-num"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Daily Distribution Capacity (Meals/Day)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={50000}
                        value={capacityMealsPerDay}
                        onChange={(e) => setCapacityMealsPerDay(Number(e.target.value) || 50)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono-num"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={vehicleAvailable}
                        onChange={(e) => setVehicleAvailable(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      Dedicated food collection vehicle available
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Accepted Food Categories
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {FOOD_CATEGORIES.map((cat) => {
                        const checked = acceptedCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleNgoCategory(cat)}
                            className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                              checked
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-slate-600 border-slate-300'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Note: Newly registered NGOs require Admin verification before claiming food donations.
                  </p>
                </div>
              )}

              {role === 'event_organizer' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Organization / Event Company Name *
                    </label>
                    <input
                      type="text"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      required
                      maxLength={160}
                      placeholder="e.g., Bayview Conventions Vizag"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Typical Event Types
                    </label>
                    <input
                      type="text"
                      value={eventTypes}
                      onChange={(e) => setEventTypes(e.target.value)}
                      maxLength={120}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <VizagAddressPicker
                value={locationVal}
                onChange={setLocationVal}
                hasMapsApiKey={hasMapsApiKey}
                labelPrefix="Visakhapatnam"
              />

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-orange-600 text-white text-sm font-semibold rounded-xl hover:bg-orange-700 transition-colors disabled:opacity-60"
                >
                  {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Complete Registration & Open Dashboard
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
