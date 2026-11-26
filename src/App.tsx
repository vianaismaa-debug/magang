import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InternWorkspace } from './components/InternWorkspace';
import { LoginView } from './components/LoginView';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { ADMIN_EMAIL, type InternProfile } from './types';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [roleReady, setRoleReady] = useState(false);
  const [internProfile, setInternProfile] = useState<InternProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setIsAdmin(false);
        setRoleReady(true);
        setInternProfile(null);
        setProfileLoaded(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    let active = true;
    setRoleReady(false);

    async function resolveRole() {
      if (!user) return;
      if (user.email === ADMIN_EMAIL && user.emailVerified) {
        if (active) {
          setIsAdmin(true);
          setRoleReady(true);
        }
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (active) {
          setIsAdmin(adminSnap.exists());
          setRoleReady(true);
        }
      } catch {
        if (active) {
          setIsAdmin(false);
          setRoleReady(true);
        }
      }
    }

    void resolveRole();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || !roleReady || isAdmin) return;

    setProfileLoaded(false);
    const ref = doc(db, 'interns', user.uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setInternProfile({
            id: snap.id,
            ...(snap.data() as Omit<InternProfile, 'id'>),
          });
        } else {
          setInternProfile(null);
        }
        setProfileLoaded(true);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `interns/${user.uid}`);
      }
    );

    return () => unsub();
  }, [authReady, user, roleReady, isAdmin]);

  async function handleSignIn() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      if (msg.includes('popup-blocked')) {
        setAuthError('Pop-up login diblokir oleh browser. Mohon izinkan pop-up untuk situs ini lalu coba kembali.');
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Gagal terhubung ke Google Sign-In. Silakan coba kembali.');
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  if (!authReady || (user && !roleReady)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Menyiapkan sesi SiMagang IKP...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onSignIn={handleSignIn}
        loading={authLoading}
        errorMessage={authError}
      />
    );
  }

  if (isAdmin) {
    return <AdminDashboard user={user} onSignOut={handleSignOut} />;
  }

  return (
    <InternWorkspace
      user={user}
      profile={internProfile}
      profileLoaded={profileLoaded}
      onSignOut={handleSignOut}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
