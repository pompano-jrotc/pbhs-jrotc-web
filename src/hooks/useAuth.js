import { useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';

export const useAuthInternal = () => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeDoc = null;
    let retryTimer = null;

    const attachDocListener = (firebaseUser) => {
      if (unsubscribeDoc) { unsubscribeDoc(); unsubscribeDoc = null; }

      const userDocRef = doc(db, "users", firebaseUser.uid);

      unsubscribeDoc = onSnapshot(userDocRef,
        (docSnap) => {
          // Clear any pending retry — we got a good snapshot.
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }

          if (docSnap.exists()) {
            const data = docSnap.data();
            // A staff-triggered suspension disables the Firebase Auth
            // account itself (blocks future sign-ins natively), but an
            // already-open session's ID token stays valid until it
            // expires. This forces an immediate sign-out the moment the
            // Firestore flag flips, instead of waiting up to an hour.
            if (data.suspended) {
              sessionStorage.setItem('accountSuspended', '1');
              signOut(auth);
              return;
            }
            setUserData(data);
            setRole(data.role || 'cadet');
          } else {
            // Doc missing in Firestore
            setUserData(null);
            setRole('guest');
          }
          setLoading(false);
        },
        (error) => {
          console.warn("Firestore: Access pending or denied.", error);

          setRole(prev => {
            if (prev !== null) {
              // A role was already confirmed this session — keep it. A transient
              // WebChannel failure or token refresh should never downgrade access.
              setLoading(false);
              return prev;
            }

            // No role confirmed yet (first snapshot errored). This commonly
            // happens during the MFA token-refresh window on page load. Retry
            // the listener once after 2 s rather than immediately surfacing
            // 'guest' (level 0) and triggering a ProtectedRoute redirect.
            retryTimer = setTimeout(() => {
              retryTimer = null;
              attachDocListener(firebaseUser);
            }, 2000);

            // Keep loading: true during the retry so ProtectedRoute shows the
            // spinner instead of redirecting with the wrong role.
            return null;
          });
        }
      );
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      // Tear down the previous user's doc listener before attaching a new one
      // (or clearing state) - this callback can fire again for the same effect run.
      if (unsubscribeDoc) { unsubscribeDoc(); unsubscribeDoc = null; }
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }

      if (firebaseUser) {
        // 1. Set the basic user object first
        setUser(firebaseUser);

        // 2. Start the listener for the Firestore user document
        attachDocListener(firebaseUser);
      } else {
        // No user logged in
        setUser(null);
        setRole(null);
        setUserData(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeDoc) unsubscribeDoc();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  return { user, role, userData, loading };
};
