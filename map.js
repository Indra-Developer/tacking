import { database } from "./firebase-config.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

/* =========================================================
   ZIGZEX PREMIUM LIVE TRACKING MAP
   Tailwind UI + Leaflet + Firebase Realtime Database
   ========================================================= */

/* -----------------------------
   1. DOM ELEMENTS
----------------------------- */
const passengerBusSearch = document.getElementById("passengerBusSearch");
const routeDisplay = document.getElementById("busRouteDisplay");
const statusDisplay = document.getElementById("statusDisplay");
const speedDisplay = document.getElementById("speedDisplay");
const driverDisplay = document.getElementById("driverDisplay");
const etaDisplay = document.getElementById("etaDisplay");
const distanceDisplay = document.getElementById("distanceDisplay");
const signalDisplay = document.getElementById("signalDisplay");
const lastUpdatedDisplay = document.getElementById("lastUpdatedDisplay");
const routeProgressText = document.getElementById("routeProgressText");
const routeProgressBar = document.getElementById("routeProgressBar");

const shareBusBtn = document.getElementById("shareBusBtn");
const followBusBtn = document.getElementById("followBusBtn");
const recenterBtn = document.getElementById("recenterBtn");

const globalAlertBanner = document.getElementById("globalAlertBanner");
const alertBannerTitle = document.getElementById("alertBannerTitle");
const alertBannerMessage = document.getElementById("alertBannerMessage");
const closeAlertBtn = document.getElementById("closeAlertBtn");

/* -----------------------------
   2. MAP SETUP
----------------------------- */
const DEFAULT_CENTER = [13.6288, 79.4192];
const DEFAULT_ZOOM = 13;

// Your previous final destination point.
// Later we can make this dynamic from route end point.
const fallbackDestination = L.latLng(13.6266, 79.4208);

const map = L.map("map", {
  zoomControl: false,
  attributionControl: true
}).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

L.control.zoom({ position: "bottomright" }).addTo(map);

// Premium clean map tiles
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  minZoom: 4
}).addTo(map);

/* -----------------------------
   3. MAP ICONS
----------------------------- */
const busIcon = L.divIcon({
  html: `
    <div style="
      width: 44px;
      height: 44px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      background: linear-gradient(135deg, #06b6d4, #2563eb);
      color: white;
      font-size: 23px;
      border: 3px solid rgba(255,255,255,0.95);
      box-shadow: 0 18px 35px rgba(2,6,23,0.45), 0 0 30px rgba(6,182,212,0.45);
      transform: translate(-2px, -2px);
    ">🚌</div>
  `,
  className: "",
  iconSize: [44, 44],
  iconAnchor: [22, 22]
});

const stopIcon = L.divIcon({
  html: `
    <div style="
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: #10b981;
      border: 4px solid white;
      box-shadow: 0 8px 18px rgba(16,185,129,0.45);
    "></div>
  `,
  className: "",
  iconSize: [18, 18],
  iconAnchor: [9, 9]
});

const startIcon = L.divIcon({
  html: `
    <div style="
      width: 24px;
      height: 24px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      background: #22c55e;
      color: white;
      border: 3px solid white;
      box-shadow: 0 8px 20px rgba(34,197,94,0.45);
      font-size: 12px;
      font-weight: 900;
    ">S</div>
  `,
  className: "",
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

const endIcon = L.divIcon({
  html: `
    <div style="
      width: 24px;
      height: 24px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      background: #ef4444;
      color: white;
      border: 3px solid white;
      box-shadow: 0 8px 20px rgba(239,68,68,0.45);
      font-size: 12px;
      font-weight: 900;
    ">E</div>
  `,
  className: "",
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

/* -----------------------------
   4. STATE MEMORY
----------------------------- */
const busMarkers = {};
const busLastLatLng = {};
const busTravelHistory = {};
const busTravelLines = {};

const routeLines = {};
const routeStopMarkers = {};
const routeStartEndMarkers = {};
const routeDataStore = {};

let selectedBusId = null;
let selectedBusData = null;
let selectedRouteName = null;
let followSelectedBus = true;
let hasAutoSelected = false;
let lastAlertTime = 0;

/* -----------------------------
   5. HELPERS
----------------------------- */
function safeText(value, fallback = "---") {
  if (value === undefined || value === null || value === "") return fallback;
  return String(value);
}

function toLatLng(point) {
  return L.latLng(Number(point.lat), Number(point.lng));
}

function formatKm(value) {
  if (!Number.isFinite(value)) return "-- km";
  if (value < 1) return `${Math.round(value * 1000)} m`;
  return `${value.toFixed(1)} km`;
}

function formatLastUpdated(timestamp) {
  if (!timestamp) return "--";

  const diffSeconds = Math.floor((Date.now() - timestamp) / 1000);

  if (diffSeconds < 5) return "Now";
  if (diffSeconds < 60) return `${diffSeconds}s`;
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m`;

  return `${Math.floor(diffSeconds / 3600)}h`;
}

function setTextColor(el, colorClass) {
  el.className = `mt-2 text-base font-black ${colorClass}`;
}

function showAlertBanner(title, message) {
  alertBannerTitle.innerText = title;
  alertBannerMessage.innerText = message;

  globalAlertBanner.classList.remove(
    "invisible",
    "pointer-events-none",
    "-translate-y-8",
    "opacity-0"
  );

  globalAlertBanner.classList.add(
    "visible",
    "pointer-events-auto",
    "translate-y-0",
    "opacity-100"
  );

  setTimeout(hideAlertBanner, 10000);
}

function hideAlertBanner() {
  globalAlertBanner.classList.add(
    "invisible",
    "pointer-events-none",
    "-translate-y-8",
    "opacity-0"
  );

  globalAlertBanner.classList.remove(
    "visible",
    "pointer-events-auto",
    "translate-y-0",
    "opacity-100"
  );
}

function getRoutePoints(routeName) {
  const route = routeDataStore[routeName];
  if (!Array.isArray(route)) return [];
  return route.filter((point) => Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng)));
}

function getDestinationForBus(busData) {
  const points = getRoutePoints(busData?.route);
  if (points.length >= 2) {
    const lastPoint = points[points.length - 1];
    return toLatLng(lastPoint);
  }

  return fallbackDestination;
}

function calculateRouteDistanceKm(points) {
  if (!points || points.length < 2) return 0;

  let totalMeters = 0;

  for (let i = 1; i < points.length; i++) {
    totalMeters += toLatLng(points[i - 1]).distanceTo(toLatLng(points[i]));
  }

  return totalMeters / 1000;
}

function calculateTravelledDistanceKm(history) {
  if (!history || history.length < 2) return 0;

  let totalMeters = 0;

  for (let i = 1; i < history.length; i++) {
    totalMeters += L.latLng(history[i - 1]).distanceTo(L.latLng(history[i]));
  }

  return totalMeters / 1000;
}

function calculateRouteProgress(busId, busData) {
  const routePoints = getRoutePoints(busData?.route);
  const fullRouteKm = calculateRouteDistanceKm(routePoints);
  const travelledKm = calculateTravelledDistanceKm(busTravelHistory[busId] || []);

  if (!fullRouteKm || fullRouteKm <= 0) {
    return {
      percentage: 0,
      travelledKm,
      fullRouteKm
    };
  }

  const percentage = Math.min(100, Math.round((travelledKm / fullRouteKm) * 100));

  return {
    percentage,
    travelledKm,
    fullRouteKm
  };
}

function updateProgressUI(percentage) {
  routeProgressText.innerText = `${percentage}%`;
  routeProgressBar.style.width = `${percentage}%`;
}

function setFollowButtonsVisibility(show) {
  if (show) {
    followBusBtn.classList.remove("hidden");
    recenterBtn.classList.remove("hidden");
  } else {
    followBusBtn.classList.add("hidden");
    recenterBtn.classList.add("hidden");
  }
}

function flyToBus(busId, zoom = 16) {
  const marker = busMarkers[busId];
  if (!marker) return;

  map.flyTo(marker.getLatLng(), zoom, {
    animate: true,
    duration: 1.1
  });
}

function clearSelectedRouteVisualFocus() {
  Object.values(routeLines).forEach((line) => {
    line.setStyle({
      opacity: 0.28,
      weight: 5
    });
  });
}

function focusSelectedRoute(routeName) {
  clearSelectedRouteVisualFocus();

  if (routeLines[routeName]) {
    routeLines[routeName].setStyle({
      opacity: 0.85,
      weight: 7
    });

    routeLines[routeName].bringToBack();
  }
}

function smoothMoveMarker(marker, fromLatLng, toLatLng, duration = 700) {
  const start = performance.now();

  function animate(now) {
    const progress = Math.min((now - start) / duration, 1);

    const lat = fromLatLng.lat + (toLatLng.lat - fromLatLng.lat) * progress;
    const lng = fromLatLng.lng + (toLatLng.lng - fromLatLng.lng) * progress;

    marker.setLatLng([lat, lng]);

    if (progress < 1) {
      requestAnimationFrame(animate);
    }
  }

  requestAnimationFrame(animate);
}

function shouldAddToHistory(busId, latLng) {
  const history = busTravelHistory[busId] || [];

  if (history.length === 0) return true;

  const last = L.latLng(history[history.length - 1]);
  const distanceMeters = last.distanceTo(latLng);

  // Avoid noisy GPS dots. Add point only if bus moved at least 8 meters.
  return distanceMeters >= 8;
}

function updateTravelledPath(busId, latLng, busData) {
  if (busData.status !== "Moving") return;

  if (!busTravelHistory[busId]) {
    busTravelHistory[busId] = [];
  }

  if (shouldAddToHistory(busId, latLng)) {
    busTravelHistory[busId].push([latLng.lat, latLng.lng]);
  }

  // Keep only recent 300 points for browser performance.
  if (busTravelHistory[busId].length > 300) {
    busTravelHistory[busId] = busTravelHistory[busId].slice(-300);
  }

  if (busTravelLines[busId]) {
    busTravelLines[busId].setLatLngs(busTravelHistory[busId]);
  } else {
    busTravelLines[busId] = L.polyline(busTravelHistory[busId], {
      color: "#06b6d4",
      weight: 7,
      opacity: 0.9,
      lineCap: "round",
      lineJoin: "round"
    }).addTo(map);
  }
}

function resetBusVisuals(busId) {
  if (busMarkers[busId]) {
    map.removeLayer(busMarkers[busId]);
    delete busMarkers[busId];
  }

  if (busTravelLines[busId]) {
    map.removeLayer(busTravelLines[busId]);
    delete busTravelLines[busId];
  }

  delete busLastLatLng[busId];
  delete busTravelHistory[busId];
}

/* -----------------------------
   6. ALERT SYSTEM
----------------------------- */
/* -----------------------------
   6. ALERT SYSTEM
----------------------------- */

let latestPassengerAlert = null;
let lastShownPassengerAlertKey = "";

function getAlertKey(alertData) {
  return `${alertData.timestamp || 0}_${alertData.target || "ALL"}`;
}

function isAlertForCurrentPassenger(alertData) {
  if (!alertData) return false;

  const target = alertData.target || "ALL";

  if (target === "ALL") return true;

  // Particular bus alert should show only when passenger selected same bus.
  return selectedBusId && target === selectedBusId;
}

function checkAndShowPassengerAlert(forceShow = false) {
  if (!latestPassengerAlert) {
    hideAlertBanner();
    return;
  }

  if (!isAlertForCurrentPassenger(latestPassengerAlert)) {
    hideAlertBanner();
    return;
  }

  const alertKey = getAlertKey(latestPassengerAlert);

  if (!forceShow && alertKey === lastShownPassengerAlertKey) {
    return;
  }

  lastShownPassengerAlertKey = alertKey;

  showAlertBanner(
    safeText(latestPassengerAlert.title, "System Alert"),
    safeText(latestPassengerAlert.message, "New update from Zigzex")
  );
}

onValue(ref(database, "zigzex/system_alert"), (snapshot) => {
  if (!snapshot.exists()) {
    latestPassengerAlert = null;
    lastShownPassengerAlertKey = "";
    hideAlertBanner();
    return;
  }

  latestPassengerAlert = snapshot.val();

  checkAndShowPassengerAlert(false);
});

closeAlertBtn.addEventListener("click", hideAlertBanner);

/* -----------------------------
   7. ROUTE DRAWING
----------------------------- */
onValue(ref(database, "zigzex/routes"), (snapshot) => {
  // Remove old route layers
  Object.values(routeLines).forEach((line) => map.removeLayer(line));
  Object.values(routeStopMarkers).flat().forEach((marker) => map.removeLayer(marker));
  Object.values(routeStartEndMarkers).flat().forEach((marker) => map.removeLayer(marker));

  for (const key in routeLines) delete routeLines[key];
  for (const key in routeStopMarkers) delete routeStopMarkers[key];
  for (const key in routeStartEndMarkers) delete routeStartEndMarkers[key];
  for (const key in routeDataStore) delete routeDataStore[key];

  if (!snapshot.exists()) return;

  const routes = snapshot.val();

  Object.entries(routes).forEach(([routeName, points]) => {
    if (!Array.isArray(points) || points.length < 2) return;

    const validPoints = points.filter(
      (point) => Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng))
    );

    if (validPoints.length < 2) return;

    routeDataStore[routeName] = validPoints;

    const latLngs = validPoints.map((point) => [Number(point.lat), Number(point.lng)]);

    // Planned route: grey google-like base path
    routeLines[routeName] = L.polyline(latLngs, {
      color: "#64748b",
      weight: 5,
      opacity: 0.28,
      lineCap: "round",
      lineJoin: "round"
    }).addTo(map);

    routeStopMarkers[routeName] = [];
    routeStartEndMarkers[routeName] = [];

    // Start marker
    const firstPoint = validPoints[0];
    const firstMarker = L.marker([firstPoint.lat, firstPoint.lng], { icon: startIcon })
      .bindPopup(`<b>${routeName}</b><br>Start point`)
      .addTo(map);

    // End marker
    const lastPoint = validPoints[validPoints.length - 1];
    const lastMarker = L.marker([lastPoint.lat, lastPoint.lng], { icon: endIcon })
      .bindPopup(`<b>${routeName}</b><br>End point`)
      .addTo(map);

    routeStartEndMarkers[routeName].push(firstMarker, lastMarker);

    // Stop markers
    validPoints.forEach((point) => {
      if (!point.name) return;

      const marker = L.marker([point.lat, point.lng], { icon: stopIcon })
        .bindPopup(`<b>${point.name}</b><br>${routeName}`)
        .addTo(map);

      routeStopMarkers[routeName].push(marker);
    });
  });

  if (selectedRouteName) {
    focusSelectedRoute(selectedRouteName);
  }
});

/* -----------------------------
   8. DASHBOARD UPDATE
----------------------------- */
function updateDashboard(busId, busData, speedKmh, lat, lng) {
  const currentLatLng = L.latLng(lat, lng);
  const destinationLatLng = getDestinationForBus(busData);

  const distanceKm = currentLatLng.distanceTo(destinationLatLng) / 1000;
  const activeSpeed = speedKmh > 5 ? speedKmh : 30;
  const etaMinutes = Math.max(1, Math.round((distanceKm / activeSpeed) * 60));

  const timestamp = busData.location?.timestamp || Date.now();
  const secondsStale = Math.floor((Date.now() - timestamp) / 1000);

  const progress = calculateRouteProgress(busId, busData);

  routeDisplay.innerText = `${busId} • ${safeText(busData.route, "No route")}`;
  driverDisplay.innerText = safeText(busData.driverName);
  speedDisplay.innerText = `${speedKmh} km/h`;
  etaDisplay.innerText = `~${etaMinutes} mins`;
  distanceDisplay.innerText = formatKm(distanceKm);
  lastUpdatedDisplay.innerText = formatLastUpdated(timestamp);
  updateProgressUI(progress.percentage);

  selectedRouteName = busData.route || null;
  focusSelectedRoute(selectedRouteName);

  if (busData.status === "Completed") {
    statusDisplay.innerText = "🏁 Trip Completed";
    setTextColor(statusDisplay, "text-slate-300");
    speedDisplay.innerText = "0 km/h";
    etaDisplay.innerText = "Arrived";
    signalDisplay.innerText = "Closed";
    return;
  }

  if (busData.status !== "Moving") {
    statusDisplay.innerText = "🔴 Stopped";
    setTextColor(statusDisplay, "text-red-300");
    speedDisplay.innerText = "0 km/h";
    etaDisplay.innerText = "-- mins";
    signalDisplay.innerText = "Idle";
    return;
  }

  if (secondsStale > 120) {
    statusDisplay.innerText = "🔄 GPS Searching";
    setTextColor(statusDisplay, "text-cyan-300");
    signalDisplay.innerText = "Weak";
    return;
  }

  if (secondsStale > 45) {
    statusDisplay.innerText = "⚠️ Signal Lost";
    setTextColor(statusDisplay, "text-orange-300");
    signalDisplay.innerText = "Lost";
    return;
  }

  if (speedKmh > 0 && speedKmh < 15) {
    statusDisplay.innerText = "⚠️ Slow Traffic";
    setTextColor(statusDisplay, "text-orange-300");
    signalDisplay.innerText = "Live";
    return;
  }

  statusDisplay.innerText = "🟢 On Time";
  setTextColor(statusDisplay, "text-emerald-300");
  signalDisplay.innerText = "Live";
}

/* -----------------------------
   9. LIVE BUSES
----------------------------- */
onValue(ref(database, "zigzex/buses"), (snapshot) => {
  const existingBusIds = new Set();
  let dropdownHTML = `<option value="">🔍 Select your bus to track...</option>`;

  if (!snapshot.exists()) {
    passengerBusSearch.innerHTML = dropdownHTML;
    return;
  }

  snapshot.forEach((childSnapshot) => {
    const busId = childSnapshot.key;
    const busData = childSnapshot.val();

    existingBusIds.add(busId);

    if (busData.status !== "Completed") {
      dropdownHTML += `<option value="${busId}">${busId} • ${safeText(busData.route, "No route")}</option>`;
    }

    const hasValidLocation =
      busData.location &&
      Number(busData.location.lat) !== 0 &&
      Number(busData.location.lng) !== 0 &&
      Number.isFinite(Number(busData.location.lat)) &&
      Number.isFinite(Number(busData.location.lng));

    if (!hasValidLocation) {
      if (selectedBusId === busId) {
        routeDisplay.innerText = `${busId} • Waiting for driver`;
        driverDisplay.innerText = safeText(busData.driverName);
        speedDisplay.innerText = "0 km/h";
        statusDisplay.innerText = "⏳ Waiting for GPS";
        setTextColor(statusDisplay, "text-orange-300");
        etaDisplay.innerText = "-- mins";
        distanceDisplay.innerText = "-- km";
        signalDisplay.innerText = "Waiting";
        lastUpdatedDisplay.innerText = "--";
        updateProgressUI(0);
      }

      return;
    }

    const lat = Number(busData.location.lat);
    const lng = Number(busData.location.lng);
    const speedKmh = Math.round((Number(busData.location.speed) || 0) * 3.6);
    const currentLatLng = L.latLng(lat, lng);

    updateTravelledPath(busId, currentLatLng, busData);

    if (busMarkers[busId]) {
      const previousLatLng = busLastLatLng[busId] || busMarkers[busId].getLatLng();
      smoothMoveMarker(busMarkers[busId], previousLatLng, currentLatLng);
    } else {
      busMarkers[busId] = L.marker(currentLatLng, { icon: busIcon })
        .bindPopup(`<b>${busId}</b><br>${safeText(busData.driverName)}<br>${safeText(busData.route)}`)
        .addTo(map);

      busMarkers[busId].on("click", () => {
        selectedBusId = busId;
        selectedBusData = busData;
        passengerBusSearch.value = busId;
        shareBusBtn.classList.remove("hidden");
        setFollowButtonsVisibility(true);
        updateDashboard(busId, busData, speedKmh, lat, lng);
        flyToBus(busId, 16);
      });
    }

    busLastLatLng[busId] = currentLatLng;

    if (selectedBusId === busId) {
      selectedBusData = busData;
      updateDashboard(busId, busData, speedKmh, lat, lng);

      if (followSelectedBus) {
        map.panTo(currentLatLng, {
          animate: true,
          duration: 0.6
        });
      }
    }
  });

  // Clean removed buses from map memory
  Object.keys(busMarkers).forEach((busId) => {
    if (!existingBusIds.has(busId)) {
      resetBusVisuals(busId);
    }
  });

  passengerBusSearch.innerHTML = dropdownHTML;

  if (selectedBusId) {
    passengerBusSearch.value = selectedBusId;
  }

  // Auto select shared bus from URL
  const urlParams = new URLSearchParams(window.location.search);
  const sharedBusId = urlParams.get("bus");

  if (sharedBusId && !hasAutoSelected && busMarkers[sharedBusId]) {
    selectedBusId = sharedBusId;
    passengerBusSearch.value = sharedBusId;
    busMarkers[sharedBusId].fire("click");
    hasAutoSelected = true;
  }
});

/* -----------------------------
   10. SELECT BUS
----------------------------- */
passengerBusSearch.addEventListener("change", (e) => {
  const chosenBusId = e.target.value;

  if (!chosenBusId) {
    selectedBusId = null;
    selectedBusData = null;
    selectedRouteName = null;
    routeDisplay.innerText = "Select a bus to track";
    driverDisplay.innerText = "---";
    speedDisplay.innerText = "0 km/h";
    statusDisplay.innerText = "Waiting";
    etaDisplay.innerText = "-- mins";
    distanceDisplay.innerText = "-- km";
    signalDisplay.innerText = "--";
    lastUpdatedDisplay.innerText = "--";
    updateProgressUI(0);
    shareBusBtn.classList.add("hidden");
    setFollowButtonsVisibility(false);
    clearSelectedRouteVisualFocus();
    return;
  }

  selectedBusId = chosenBusId;
shareBusBtn.classList.remove("hidden");
setFollowButtonsVisibility(true);

// Check latest active alert again after passenger selects a bus.
checkAndShowPassengerAlert(true);
  if (busMarkers[chosenBusId]) {
    busMarkers[chosenBusId].fire("click");
  } else {
    routeDisplay.innerText = `${chosenBusId} • Waiting for GPS`;
    statusDisplay.innerText = "⏳ Waiting for Driver";
    setTextColor(statusDisplay, "text-orange-300");
  }
});

/* -----------------------------
   11. BUTTONS
----------------------------- */
shareBusBtn.addEventListener("click", () => {
  if (!selectedBusId) return;

  const shareUrl = `${window.location.origin}${window.location.pathname}?bus=${selectedBusId}`;

  navigator.clipboard.writeText(shareUrl).then(() => {
    const originalText = shareBusBtn.innerText;

    shareBusBtn.innerText = "✅ Link Copied!";
    shareBusBtn.classList.remove("text-cyan-200");
    shareBusBtn.classList.add("text-emerald-300");

    setTimeout(() => {
      shareBusBtn.innerText = originalText;
      shareBusBtn.classList.remove("text-emerald-300");
      shareBusBtn.classList.add("text-cyan-200");
    }, 1800);
  });
});

followBusBtn.addEventListener("click", () => {
  followSelectedBus = !followSelectedBus;

  followBusBtn.innerText = followSelectedBus ? "🎯 Following" : "🎯 Follow";
  followBusBtn.classList.toggle("bg-cyan-400/20", followSelectedBus);

  if (followSelectedBus && selectedBusId) {
    flyToBus(selectedBusId, 16);
  }
});

recenterBtn.addEventListener("click", () => {
  if (selectedBusId) {
    flyToBus(selectedBusId, 16);
  } else {
    map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, {
      animate: true,
      duration: 1
    });
  }
});

// User manually moves map, so stop auto-follow.
map.on("dragstart", () => {
  if (!selectedBusId) return;

  followSelectedBus = false;
  followBusBtn.innerText = "🎯 Follow";
  followBusBtn.classList.remove("bg-cyan-400/20");
});

/* -----------------------------
   12. LIVE TIME REFRESH
----------------------------- */
setInterval(() => {
  if (!selectedBusId || !selectedBusData?.location) return;

  const timestamp = selectedBusData.location.timestamp || Date.now();
  lastUpdatedDisplay.innerText = formatLastUpdated(timestamp);
}, 5000);