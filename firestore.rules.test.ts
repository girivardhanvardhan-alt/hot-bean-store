// Firestore Security Rules TDD Specification against the "Dirty Dozen" Payloads
// Run with @firebase/rules-unit-testing against a local Firestore Emulator.
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import fs from 'node:fs';

async function runDirtyDozenSuite() {
  const testEnv = await initializeTestEnvironment({
    projectId: 'encoded-entry-b7cdj',
    firestore: {
      rules: fs.readFileSync('./firestore.rules', 'utf8'),
    },
  });

  const userA = testEnv.authenticatedContext('userA', { email: 'a@example.com', email_verified: true });
  const userB = testEnv.authenticatedContext('userB', { email: 'b@example.com', email_verified: true });
  const unverifiedA = testEnv.authenticatedContext('userA', { email: 'a@example.com', email_verified: false });
  const anon = testEnv.unauthenticatedContext();

  // Payload 8: Orphaned subcollection write before parent exists -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA/brewRecipes/recipe1'), {
      recipeId: 'recipe1',
      ownerId: 'userA',
      methodId: 'v60',
      methodName: 'V60 Pour-Over',
      doseGrams: 18,
      waterMl: 288,
      tempCelsius: 93,
      notes: 'Clean cup',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 3: Unverified email write -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(unverifiedA.firestore(), 'users/userA'), {
      uid: 'userA',
      displayName: 'Alice',
      preferredRoast: 'Medium',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 4: Identity spoofing on create -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userB',
      displayName: 'Alice',
      preferredRoast: 'Medium',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 5: Shadow field injection -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userA',
      displayName: 'Alice',
      preferredRoast: 'Medium',
      isAdmin: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 6: Forged client timestamp -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userA',
      displayName: 'Alice',
      preferredRoast: 'Medium',
      createdAt: new Date(0),
      updatedAt: serverTimestamp(),
    })
  );

  // Valid parent creation -> SUCCEEDS
  await assertSucceeds(
    setDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userA',
      displayName: 'Alice',
      preferredRoast: 'Medium',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 1 & 2: Unauthenticated and cross-user reads -> PERMISSION_DENIED
  await assertFails(getDoc(doc(anon.firestore(), 'users/userA')));
  await assertFails(getDoc(doc(userB.firestore(), 'users/userA')));

  // Payload 7: Invalid ID poisoning -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA/brewRecipes', 'bad$id!'), {
      recipeId: 'bad$id!',
      ownerId: 'userA',
      methodId: 'v60',
      methodName: 'V60',
      doseGrams: 18,
      waterMl: 288,
      tempCelsius: 93,
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 9: Immutable field tampering -> PERMISSION_DENIED
  await assertFails(
    updateDoc(doc(userA.firestore(), 'users/userA'), {
      uid: 'userB',
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 10: Value poisoning (out-of-range doseGrams) -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA/brewRecipes/recipe1'), {
      recipeId: 'recipe1',
      ownerId: 'userA',
      methodId: 'v60',
      methodName: 'V60 Pour-Over',
      doseGrams: 9999,
      waterMl: 288,
      tempCelsius: 93,
      notes: 'Poison',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Payload 11: Invalid enum injection -> PERMISSION_DENIED
  await assertFails(
    setDoc(doc(userA.firestore(), 'users/userA/favorites/fav1'), {
      productId: 'fav1',
      ownerId: 'userA',
      productName: 'Gedeb V60',
      kind: 'admin_override',
      createdAt: serverTimestamp(),
    })
  );

  // Payload 12: Blanket list scraping -> PERMISSION_DENIED
  await assertFails(getDocs(collection(userB.firestore(), 'users')));
  await assertFails(getDocs(collection(userB.firestore(), 'users/userA/brewRecipes')));

  await testEnv.cleanup();
}

export { runDirtyDozenSuite };
