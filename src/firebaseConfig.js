import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyBnwb5xsmSwV5Os60EW_Te8TwbarCvyp-0",
  authDomain: "aquagrow-ec0e9.firebaseapp.com",
  databaseURL: "https://aquagrow-ec0e9-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "aquagrow-ec0e9",
  storageBucket: "aquagrow-ec0e9.firebasestorage.app",
  messagingSenderId: "386866256309",
  appId: "1:386866256309:web:91fcd03552acd6b7a6a1fc"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database and get a reference to the service
export const database = getDatabase(app);
export const auth = getAuth(app);