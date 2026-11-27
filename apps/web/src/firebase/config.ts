/**
 * Firebase web config: public by design (it identifies the project; it is not a secret).
 * This is the ONLY place it lives. There is deliberately no measurement ID: Under the Sink uses
 * no analytics of any kind. Filled in after the web app is registered (S0, owner's OK).
 */
export const firebaseConfig = {
  apiKey: "",
  authDomain: "second-look-3ed8c.firebaseapp.com",
  projectId: "second-look-3ed8c",
  storageBucket: "second-look-3ed8c.firebasestorage.app",
  messagingSenderId: "470074965309",
  appId: "",
} as const;
