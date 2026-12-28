// Auth real, não perfis em localStorage. As regras Firestore exigem o UID do token.
import {GoogleAuthProvider,signInWithPopup,createUserWithEmailAndPassword,sendEmailVerification,signInWithEmailAndPassword,onAuthStateChanged,signOut} from 'firebase/auth';

export const observeIdentity=(auth,onUser,onError)=>onAuthStateChanged(auth,onUser,onError);
export const loginEmail=(auth,email,password)=>signInWithEmailAndPassword(auth,email.trim(),password);
export async function registerEmail(auth,email,password){
  const credential=await createUserWithEmailAndPassword(auth,email.trim(),password);
  await sendEmailVerification(credential.user);
  return credential;
}
export async function loginGoogle(auth){
  return signInWithPopup(auth,new GoogleAuthProvider());
}
export const logout=(auth)=>signOut(auth);
