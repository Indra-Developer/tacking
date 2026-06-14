// Zigzex Firebase Configuration
// Keep this file simple because all pages import auth and database from here.

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

/*
  Firebase web config is required for frontend apps.
  Do not put Razorpay secret keys, admin SDK keys, or private server keys here.
*/
const firebaseConfig = {
  apiKey: "AIzaSyCKugM4DNXSWxuQXVfJI0jX7WIHmWP4_wM",
  authDomain: "zigzex-bus-tracking.firebaseapp.com",
  databaseURL: "https://zigzex-bus-tracking-default-rtdb.firebaseio.com",
  projectId: "zigzex-bus-tracking",
  storageBucket: "zigzex-bus-tracking.firebasestorage.app",
  messagingSenderId: "428394537349",
  appId: "1:428394537349:web:243f3503b2d86d44c3e4ec"
};

// Prevent duplicate Firebase initialization.
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Firebase services
const auth = getAuth(app);
const database = getDatabase(app);

// Main database root path used in this project
const DB_ROOT = "zigzex";

// Reusable database paths
const DB_PATHS = {
  root: DB_ROOT,
  buses: `${DB_ROOT}/buses`,
  drivers: `${DB_ROOT}/drivers`,
  routes: `${DB_ROOT}/routes`,
  systemAlert: `${DB_ROOT}/system_alert`
};

export { app, auth, database, DB_PATHS };