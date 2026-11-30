import React, { useEffect, useState } from 'react';
import { User as FirebaseUser, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { AlertCircle, KeyRound, Loader2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { auth, db, googleProvider } from '../firebase';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: FirebaseUser | null;
  onAdminAuthenticated: (token: string) => void;
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'pathivadajahnavi3000@gmail.com';

export const AdminLoginModal: React.FC<Props> = ({
  isOpen,
  onClose,
  firebaseUser,
  onAdminAuthenticated,
}) => {
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    void fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d: { passcodeConfigured?: boolean }) => {
        setPasscodeConfigured(Boolean(d.passcodeConfigured));
      })
      .catch(() => setPasscodeConfigured(true));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !firebaseUser) {
      setIsFirebaseAdmin(false);
      return;
    }
    let cancelled = false;
    const check = async () => {
      setCheckingAdmin(true);
      try {
        if (
          firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
          firebaseUser.emailVerified
        ) {
          if (!cancelled) setIsFirebaseAdmin(true);
          return;
        }
        const snap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        if (!cancelled) {
          setIsFirebaseAdmin(snap.exists() && firebaseUser.emailVerified);
        }
      } catch {
        if (!cancelled) setIsFirebaseAdmin(false);
      } finally {
        if (!cancelled) setCheckingAdmin(false);
      }
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [isOpen, firebaseUser]);

  if (!isOpen) return null;

  const handleAdminGoogleSignIn = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      if (firebaseUser) {
        await signOut(auth);
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetupPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg(null);
    if (passcode.trim().length < 6) {
      setErrorMsg('Passcode must be at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setErrorMsg('Passcodes do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/setup-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: passcode.trim(),
          email: firebaseUser.email,
          uid: firebaseUser.uid,
        }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Failed to set admin passcode.');
      }
      setPasscode('');
      setConfirmPasscode('');
      onAdminAuthenticated(data.token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Passcode setup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg(null);
    if (!passcode.trim()) {
      setErrorMsg('Please enter the admin security passcode.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/verify-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: passcode.trim(),
          email: firebaseUser.email,
          uid: firebaseUser.uid,
        }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Passcode verification failed.');
      }
      setPasscode('');
      onAdminAuthenticated(data.token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Restricted Operations Console
              </p>
              <h2 className="text-base font-bold text-slate-900">AI powered Food Distributed system for Zero Hunger – Admin Portal</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin modal"
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!firebaseUser && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Admin access is strictly separated from donor and NGO registration. Sign in with your authorized administrator Google account to continue.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAdminGoogleSignIn()}
                className="w-full py-2.5 px-4 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Sign In with Admin Google Account
              </button>
            </div>
          )}

          {firebaseUser && checkingAdmin && (
            <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
              <span>Verifying administrator privileges...</span>
            </div>
          )}

          {firebaseUser && !checkingAdmin && !isFirebaseAdmin && (
            <div className="space-y-4">
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 space-y-1">
                  <p className="font-semibold">Account Not Authorized for Admin Portal</p>
                  <p>
                    Signed in as <strong>{firebaseUser.email}</strong>, which does not have Visakhapatnam administrator permissions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAdminGoogleSignIn()}
                className="w-full py-2.5 px-4 border border-slate-300 text-slate-800 text-xs font-semibold rounded-xl hover:bg-slate-50"
              >
                Switch Google Account
              </button>
            </div>
          )}

          {firebaseUser && !checkingAdmin && isFirebaseAdmin && passcodeConfigured === false && (
            <form onSubmit={handleSetupPasscode} className="space-y-3.5">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                Admin Google identity verified ({firebaseUser.email}). Create a first-run server security passcode (or configure <code className="font-mono">ADMIN_PASSCODE</code> on the server).
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Create Admin Passcode (min 6 chars) *
                </label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Admin Passcode *
                </label>
                <input
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 bg-orange-600 text-white text-sm font-semibold rounded-xl hover:bg-orange-700 flex items-center justify-center gap-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Passcode & Enter Admin Console
              </button>
            </form>
          )}

          {firebaseUser && !checkingAdmin && isFirebaseAdmin && passcodeConfigured !== false && (
            <form onSubmit={handleVerifyPasscode} className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Verified as <strong>{firebaseUser.email}</strong>. Enter your admin passcode to unlock moderation controls.
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Security Passcode *
                </label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                  placeholder="Enter admin passcode"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Unlock Admin Dashboard
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
