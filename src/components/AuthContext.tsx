import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';

export interface SavedBrewRecipe {
  recipeId: string;
  ownerId: string;
  methodId: 'v60' | 'chemex' | 'aeropress' | 'french-press' | 'espresso';
  methodName: string;
  doseGrams: number;
  waterMl: number;
  tempCelsius: number;
  notes: string;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  savedRecipes: SavedBrewRecipe[];
  favoriteIds: string[];
  saveBrewRecipe: (recipe: Omit<SavedBrewRecipe, 'ownerId'>) => Promise<boolean>;
  deleteBrewRecipe: (recipeId: string) => Promise<void>;
  toggleFavorite: (product: { id: string; name: string; kind: 'brew' | 'bean' }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeId(raw: string, maxLen: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
  return cleaned || `item-${Date.now()}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [savedRecipes, setSavedRecipes] = useState<SavedBrewRecipe[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfileReady(false);
        setSavedRecipes([]);
        setFavoriteIds([]);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    const ensureProfile = async () => {
      const safeUid = sanitizeId(user.uid, 128);
      const profilePath = `users/${safeUid}`;
      const profileRef = doc(db, 'users', safeUid);

      try {
        const snap = await getDoc(profileRef);
        if (!snap.exists()) {
          const displayName = (user.displayName || 'Coffee Member')
            .trim()
            .slice(0, 80) || 'Coffee Member';
          await setDoc(profileRef, {
            uid: safeUid,
            displayName,
            preferredRoast: 'Medium',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (!cancelled) setProfileReady(true);
      } catch (err) {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.WRITE, profilePath);
        }
      }
    };

    void ensureProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const safeUid = sanitizeId(user.uid, 128);
    const recipesPath = `users/${safeUid}/brewRecipes`;
    const favoritesPath = `users/${safeUid}/favorites`;

    const recipesQuery = query(
      collection(db, 'users', safeUid, 'brewRecipes'),
      orderBy('createdAt', 'desc')
    );

    const unsubRecipes = onSnapshot(
      recipesQuery,
      (snapshot) => {
        const items: SavedBrewRecipe[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            recipeId: String(data.recipeId || d.id),
            ownerId: String(data.ownerId || safeUid),
            methodId: data.methodId as SavedBrewRecipe['methodId'],
            methodName: String(data.methodName || ''),
            doseGrams: Number(data.doseGrams || 18),
            waterMl: Number(data.waterMl || 288),
            tempCelsius: Number(data.tempCelsius || 93),
            notes: String(data.notes || ''),
          };
        });
        setSavedRecipes(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, recipesPath);
      }
    );

    const unsubFavorites = onSnapshot(
      collection(db, 'users', safeUid, 'favorites'),
      (snapshot) => {
        setFavoriteIds(snapshot.docs.map((d) => String(d.data().productId || d.id)));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, favoritesPath);
      }
    );

    return () => {
      unsubRecipes();
      unsubFavorites();
    };
  }, [authReady, user, profileReady]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      return result.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Unable to complete Google sign-in. Please allow popups and try again.');
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const saveBrewRecipe = useCallback(
    async (recipe: Omit<SavedBrewRecipe, 'ownerId'>) => {
      const activeUser = auth.currentUser;
      if (!activeUser) return false;
      const safeUid = sanitizeId(activeUser.uid, 128);
      const safeRecipeId = sanitizeId(recipe.recipeId, 64);
      const path = `users/${safeUid}/brewRecipes/${safeRecipeId}`;

      try {
        await setDoc(doc(db, 'users', safeUid, 'brewRecipes', safeRecipeId), {
          recipeId: safeRecipeId,
          ownerId: safeUid,
          methodId: recipe.methodId,
          methodName: recipe.methodName.trim().slice(0, 60) || 'Pour-Over',
          doseGrams: Math.min(100, Math.max(10, Math.round(recipe.doseGrams))),
          waterMl: Math.min(1500, Math.max(20, Math.round(recipe.waterMl))),
          tempCelsius: Math.min(100, Math.max(80, Math.round(recipe.tempCelsius))),
          notes: recipe.notes.trim().slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteBrewRecipe = useCallback(async (recipeId: string) => {
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    const safeUid = sanitizeId(activeUser.uid, 128);
    const safeRecipeId = sanitizeId(recipeId, 64);
    const path = `users/${safeUid}/brewRecipes/${safeRecipeId}`;
    try {
      await deleteDoc(doc(db, 'users', safeUid, 'brewRecipes', safeRecipeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const toggleFavorite = useCallback(
    async (product: { id: string; name: string; kind: 'brew' | 'bean' }) => {
      const activeUser = auth.currentUser;
      if (!activeUser) return;
      const safeUid = sanitizeId(activeUser.uid, 128);
      const safeProductId = sanitizeId(product.id, 64);
      const path = `users/${safeUid}/favorites/${safeProductId}`;
      const isFav = favoriteIds.includes(safeProductId);

      try {
        if (isFav) {
          await deleteDoc(doc(db, 'users', safeUid, 'favorites', safeProductId));
        } else {
          await setDoc(doc(db, 'users', safeUid, 'favorites', safeProductId), {
            productId: safeProductId,
            ownerId: safeUid,
            productName: product.name.trim().slice(0, 80) || 'Coffee Selection',
            kind: product.kind,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isFav ? OperationType.DELETE : OperationType.CREATE,
          path
        );
      }
    },
    [favoriteIds]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signOutUser,
        getIdToken,
        savedRecipes,
        favoriteIds,
        saveBrewRecipe,
        deleteBrewRecipe,
        toggleFavorite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
