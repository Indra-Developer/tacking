import { auth } from "./firebase-config.js";

import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

/* =========================================================
   ZIGZEX PREMIUM AUTH SYSTEM
   Works with login.html Tailwind UI
   ========================================================= */

const emailInput = document.getElementById("emailInput");
const passwordInput = document.getElementById("passwordInput");
const loginBtn = document.getElementById("loginBtn");
const forgotBtn = document.getElementById("forgotBtn");
const errorMessage = document.getElementById("errorMessage");

function showMessage(message, type = "error") {
  errorMessage.innerText = message;
  errorMessage.classList.remove("hidden");

  if (type === "success") {
    errorMessage.className =
      "mb-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-center text-sm font-bold text-emerald-300";
  } else if (type === "warning") {
    errorMessage.className =
      "mb-4 rounded-2xl border border-orange-400/20 bg-orange-500/10 p-3 text-center text-sm font-bold text-orange-300";
  } else {
    errorMessage.className =
      "mb-4 rounded-2xl border border-red-400/20 bg-red-500/10 p-3 text-center text-sm font-bold text-red-300";
  }
}

function hideMessage() {
  errorMessage.innerText = "";
  errorMessage.classList.add("hidden");
}

function setLoading(isLoading) {
  if (isLoading) {
    loginBtn.disabled = true;
    loginBtn.innerText = "Checking...";
    loginBtn.classList.add("opacity-70", "cursor-not-allowed");
  } else {
    loginBtn.disabled = false;
    loginBtn.innerText = "Sign In";
    loginBtn.classList.remove("opacity-70", "cursor-not-allowed");
  }
}

function getFriendlyAuthError(errorCode) {
  const errors = {
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/user-disabled": "This admin account has been disabled.",
    "auth/user-not-found": "No admin account found with this email.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/too-many-requests": "Too many failed attempts. Try again later.",
    "auth/network-request-failed": "Network error. Please check your internet connection.",
    "auth/missing-password": "Please enter your password."
  };

  return errors[errorCode] || "Login failed. Please try again.";
}

async function handleLogin() {
  hideMessage();

  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();

  if (!email) {
    showMessage("Please enter your email address.");
    emailInput.focus();
    return;
  }

  if (!password) {
    showMessage("Please enter your password.");
    passwordInput.focus();
    return;
  }

  setLoading(true);

  try {
    await signInWithEmailAndPassword(auth, email, password);
    window.location.href = "admin.html";
  } catch (error) {
    showMessage(getFriendlyAuthError(error.code));
    setLoading(false);
  }
}

async function handleForgotPassword() {
  hideMessage();

  const email = emailInput.value.trim();

  if (!email) {
    showMessage("Enter your email first, then click Forgot Password.", "warning");
    emailInput.focus();
    return;
  }

  forgotBtn.disabled = true;
  forgotBtn.innerText = "Sending reset link...";

  try {
    await sendPasswordResetEmail(auth, email);
    showMessage("Password reset link sent to your email.", "success");
  } catch (error) {
    showMessage(getFriendlyAuthError(error.code));
  } finally {
    forgotBtn.disabled = false;
    forgotBtn.innerText = "Forgot Password?";
  }
}

loginBtn.addEventListener("click", handleLogin);
forgotBtn.addEventListener("click", handleForgotPassword);

[emailInput, passwordInput].forEach((input) => {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      handleLogin();
    }
  });
});

// Already logged-in admin should go directly to admin dashboard.
onAuthStateChanged(auth, (user) => {
  if (user) {
    window.location.href = "admin.html";
  }
});