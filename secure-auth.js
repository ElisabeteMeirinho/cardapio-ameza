// Auth real, não perfis em localStorage. As regras Firestore exigem o UID do token.
import {GoogleAuthProvider,signInWithPopup,signInAnonymously,createUserWithEmailAndPassword,sendEmailVerification,signInWithEmailAndPassword,linkWithPopup,onAuthStateChanged,signOut} from 'firebase/auth';

export const observeIdentity=(auth,onUser,onError)=>onAuthStateChanged(auth,onUser,onError);
export const loginEmail=(auth,email,password)=>signInWithEmailAndPassword(auth,email.trim(),password);
export async function registerEmail(auth,email,password){
  const credential=await createUserWithEmailAndPassword(auth,email.trim(),password);
  await sendEmailVerification(credential.user);
  return credential;
}
export async function continueAsGuest(auth){
  if(auth.currentUser)return auth.currentUser;
  return (await signInAnonymously(auth)).user;
}
export async function loginGoogle(auth){
  const provider=new GoogleAuthProvider();
  // Preserva o UID dos pedidos feitos como visitante. Em caso de conflito com
  // uma conta Google existente, não funde pedidos automaticamente.
  if(auth.currentUser?.isAnonymous)return linkWithPopup(auth.currentUser,provider);
  return signInWithPopup(auth,provider);
}
export const logout=(auth)=>signOut(auth);
