import { getApp, getApps, initializeApp } from "firebase/app";
import { GoogleAuthProvider, getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

export const firebaseConfig = {
  apiKey: "AIzaSyCGWIxSIRZmFP9vMPfcUnID38zpInPiqww",
  authDomain: "viru-business.firebaseapp.com",
  projectId: "viru-business",
  storageBucket: "viru-business.firebasestorage.app",
  messagingSenderId: "944126254899",
  appId: "1:944126254899:web:780bd1d6acee747b70a846",
  measurementId: "G-T0LBD09K76",
};

export const FIRESTORE_DATABASE_ID =
  "ai-studio-android-virbusin-03714aad-55ef-4959-b159-9ec92cd6c96e";

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
