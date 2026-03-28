/* app.js — Full app with:
   - exact Geocode template usage (MAPS_GEOCODE_BASE + encodeURIComponent(query) + MAPS_GEOCODE_SUFFIX)
   - Google Maps + Places autocomplete
   - Open-Meteo current + 7-day forecast + hourly humidity + daily sunrise/sunset
   - SVG icons (inline sprite) used for forecast + hero
   - Hero animated background depending on weather
   - New loader animation (debounced)
   - Save/export places
*/

/* ---------------- CONFIG ---------------- */
const GOOGLE_API_KEY = "AIzaSyCj9vV-H4Q-Sm6SFHChoGkkEe0J-27qw6U";
const WEATHER_OPENWEATHER_KEY = ""; // optional (not used for 7-day here)
const MAPS_GEOCODE_BASE = "https://maps.googleapis.com/maps/api/geocode/json?address=";
const MAPS_GEOCODE_SUFFIX = `&region=in&key=${GOOGLE_API_KEY}`;
const STORAGE_KEY = "mapmaster_saved_places_v3";

/* ---------- DOM ---------- */
const loader = document.getElementById("loader");
const addressInput = document.getElementById("addressInput");
const autocompleteList = document.getElementById("autocompleteList");
const searchBtn = document.getElementById("searchBtn");
const locateMeBtn = document.getElementById("locateMe");
const mapTypeSelect = document.getElementById("mapType");
const streetViewBtn = document.getElementById("streetViewBtn");
const resetBtn = document.getElementById("resetBtn");
const savePlaceBtn = document.getElementById("savePlaceBtn");
const exportSavedBtn = document.getElementById("exportSavedBtn");
const showSavedBtn = document.getElementById("showSavedBtn");
const clearSavedBtn = document.getElementById("clearSavedBtn");

const heroLocation = document.getElementById("heroLocation");
const heroSub = document.getElementById("heroSub");
const heroTemp = document.getElementById("heroTemp");
const heroCond = document.getElementById("heroCond");
const heroWind = document.getElementById("heroWind");
const heroHum = document.getElementById("heroHum");
const heroSun = document.getElementById("heroSun");
const heroIconWrap = document.getElementById("heroIcon");

const forecastWrap = document.getElementById("forecastWrap");
const suggestionsList = document.getElementById("suggestionsList");
const savedPlacesList = document.getElementById("savedPlaces");

/* ---------- Map / state ---------- */
let map, marker, panorama;
let placesService, autocompleteService;
let currentPlace = null;
let isStreetViewVisible = false;

/* ---------- Loader (debounced) ---------- */
let _loaderTimer = null;
function showLoader(text = "Loading…", minMs = 300) {
  try { document.getElementById("loaderText").textContent = text; } catch (e) {}
  const loaderEl = document.getElementById("loader");
  if (loaderEl.getAttribute("aria-hidden") === "false") return;
  _loaderTimer = setTimeout(() => {
    loaderEl.setAttribute("aria-hidden", "false");
    loaderEl.dataset._loaderStart = Date.now();
    _loaderTimer = null;
  }, 40);
}
function hideLoader(force = false) {
  const loaderEl = document.getElementById("loader");
  if (!loaderEl) return;
  const start = Number(loaderEl.dataset._loaderStart || 0);
  const elapsed = Date.now() - start;
  const MIN_VISIBLE = 350;
  if (!force && start && elapsed < MIN_VISIBLE) {
    const remaining = MIN_VISIBLE - elapsed;
    loaderEl._del = setTimeout(() => {
      loaderEl.setAttribute("aria-hidden", "true");
      loaderEl.removeAttribute("data-_loaderStart");
      clearTimeout(loaderEl._del);
      loaderEl._del = null;
    }, remaining + 30);
    return;
  }
  loaderEl.setAttribute("aria-hidden", "true");
  loaderEl.removeAttribute("data-_loaderStart");
}

/* ---------- Utilities ---------- */
function escapeHtml(s){ return String(s||"").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function persistSaved(arr){ localStorage.setItem(STORAGE_KEY, JSON.stringify(arr)); }
function readSaved(){ return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }

/* ---------- Load Google Maps JS ---------- */
function loadGoogleMaps() {
  showLoader("Loading Google Maps...");
  const url = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_API_KEY}&libraries=places&callback=__initMap`;
  const s = document.createElement("script");
  s.src = url; s.async = true; s.defer = true;
  s.onerror = () => { hideLoader(true); alert("Failed loading Google Maps. Check API key/network."); };
  document.head.appendChild(s);
}

/* ---------- Init ---------- */
window.__initMap = function() {
  const india = { lat: 22.5937, lng: 78.9629 };
  map = new google.maps.Map(document.getElementById("map"), {
    center: india, zoom: 5, mapTypeId: "roadmap", streetViewControl: false, fullscreenControl: true
  });

  marker = new google.maps.Marker({ map, position: india, draggable: false });
  panorama = new google.maps.StreetViewPanorama(document.createElement("div"));
  placesService = new google.maps.places.PlacesService(map);
  autocompleteService = new google.maps.places.AutocompleteService();

  map.addListener("click", (e) => {
    const lat = e.latLng.lat(), lng = e.latLng.lng();
    setMarkerAndInfo({ lat, lng });
  });

  wireUpUI();
  hideLoader();
};

/* ---------- UI wiring ---------- */
function wireUpUI(){
  searchBtn.addEventListener("click", onSearch);
  addressInput.addEventListener("input", onAddressInput);
  addressInput.addEventListener("keydown", (e) => { if (e.key === "Enter") onSearch(); });
  locateMeBtn.addEventListener("click", getMyLocation);
  mapTypeSelect.addEventListener("change", (e) => map.setMapTypeId(e.target.value));
  streetViewBtn.addEventListener("click", toggleStreetView);
  resetBtn.addEventListener("click", resetMap);
  savePlaceBtn.addEventListener("click", saveCurrentPlace);
  exportSavedBtn.addEventListener("click", exportSavedPlaces);
  showSavedBtn.addEventListener("click", () => populateSavedPlaces(true));
  clearSavedBtn.addEventListener("click", clearSavedPlaces);
  populateSavedPlaces(false);
}

/* ---------- Autocomplete ---------- */
let autocompleteTimer = 0;
function onAddressInput(e){
  const q = e.target.value.trim();
  if (!q){ autocompleteList.innerHTML = ""; autocompleteList.hidden = true; return; }
  clearTimeout(autocompleteTimer);
  autocompleteTimer = setTimeout(() => {
    autocompleteService.getPlacePredictions({ input: q, componentRestrictions: { country: "in" } }, (predictions, status) => {
      if (status !== google.maps.places.PlacesServiceStatus.OK || !predictions){ autocompleteList.innerHTML=""; autocompleteList.hidden=true; return; }
      autocompleteList.innerHTML = predictions.map(p => `<div class="autocomplete-item" data-placeid="${p.place_id}">${escapeHtml(p.description)}</div>`).join("");
      autocompleteList.hidden = false;
      Array.from(autocompleteList.children).forEach(item => {
        item.addEventListener("click", () => {
          const placeId = item.dataset.placeid;
          addressInput.value = item.textContent;
          autocompleteList.innerHTML = ""; autocompleteList.hidden = true;
          showLoader("Fetching place...");
          placesService.getDetails({ placeId, fields: ["geometry","formatted_address","name"] }, (place, st) => {
            hideLoader();
            if (st !== google.maps.places.PlacesServiceStatus.OK || !place || !place.geometry){ alert("Could not fetch place details."); return; }
            const loc = place.geometry.location;
            setMarkerAndInfo({ lat: loc.lat(), lng: loc.lng(), formatted: place.formatted_address || place.name, raw: place });
          });
        });
      });
    });
  }, 160);
}

/* ---------- Geocode with your template ---------- */
async function geocodeUsingYourTemplate(query){
  const url = MAPS_GEOCODE_BASE + encodeURIComponent(query) + MAPS_GEOCODE_SUFFIX;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Geocode fetch failed");
  const j = await res.json();
  return j;
}

/* ---------- Search ---------- */
async function onSearch(){
  const q = addressInput.value.trim(); if (!q) return;
  showLoader("Geocoding…");
  try {
    const j = await geocodeUsingYourTemplate(q);
    hideLoader();
    if (!j || j.status !== "OK" || !j.results || j.results.length === 0){ alert("No results from geocode."); return; }
    const r = j.results[0]; const loc = r.geometry.location;
    setMarkerAndInfo({ lat: loc.lat, lng: loc.lng, formatted: r.formatted_address, raw: r });
  } catch(err){ hideLoader(); console.error(err); alert("Geocode failed."); }
}

/* ---------- Set marker and fetch weather (current + 7-day + hourly humidity) ---------- */
async function setMarkerAndInfo({ lat, lng, formatted = null, raw = null }){
  currentPlace = { lat, lng, formatted, raw };
  marker.setPosition({ lat, lng });
  map.panTo({ lat, lng }); map.setZoom(13);

  if (!formatted){
    try { const rev = await geocodeUsingYourTemplate(`${lat},${lng}`); formatted = rev && rev.results && rev.results[0] ? rev.results[0].formatted_address : `${lat.toFixed(5)}, ${lng.toFixed(5)}`; }
    catch(_) { formatted = `${lat.toFixed(5)}, ${lng.toFixed(5)}`; }
  }

  heroLocation.textContent = formatted;
  heroSub.textContent = new Date().toLocaleString();

  await fetchWeather_OpenMeteo(lat, lng);
}

/* ---------- Open-Meteo fetch: current + daily(7) + hourly(humidity) ---------- */
async function fetchWeather_OpenMeteo(lat, lng){
  showLoader("Fetching 7-day forecast…");
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode,sunrise,sunset&hourly=relativehumidity_2m&timezone=auto&forecast_days=7`;
    const r = await fetch(url);
    const j = await r.json();
    hideLoader();
    if (!j || (!j.current_weather && !j.daily)){ suggestionsList.innerHTML = "<li>Weather data unavailable.</li>"; return; }
    renderWeatherHero(j);
    render7DayForecast(j);
    renderSuggestionsFromOpenMeteo(j);
    animateHeroByWeather(j.current_weather?.weathercode ?? (j.daily?.weathercode?.[0] ?? 0));
  } catch(err){ hideLoader(); console.error(err); suggestionsList.innerHTML = "<li>Could not fetch weather.</li>"; }
}

/* ---------- Render hero: temperature, humidity, sunrise/sunset ---------- */
function renderWeatherHero(data){
  const cw = data.current_weather;
  const daily = data.daily;
  if (!cw) return;
  const desc = mapOpenMeteoCodeToText(cw.weathercode);
  heroTemp.textContent = `${Math.round(cw.temperature)}°C`;
  heroCond.textContent = desc;
  heroWind.textContent = `${cw.windspeed} m/s`;

  // get humidity from hourly array: find nearest hour to now
  let humidityText = "—%";
  if (data.hourly && data.hourly.time && data.hourly.relativehumidity_2m){
    const hours = data.hourly.time;
    const hums = data.hourly.relativehumidity_2m;
    const nowTs = Date.now();
    let bestIdx = 0; let bestDiff = Infinity;
    for (let i=0;i<hours.length;i++){
      const ts = Date.parse(hours[i]);
      const diff = Math.abs(ts - nowTs);
      if (diff < bestDiff){ bestDiff = diff; bestIdx = i; }
    }
    const hum = hums[bestIdx];
    if (typeof hum === "number") humidityText = `${Math.round(hum)}%`;
  }
  heroHum.textContent = humidityText;

  // sunrise/sunset from daily[0]
  let sunText = "— / —";
  if (daily && daily.sunrise && daily.sunset){
    sunText = `${new Date(daily.sunrise[0]).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})} / ${new Date(daily.sunset[0]).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;
  }
  heroSun.textContent = sunText;

  // hero icon
  const code = cw.weathercode;
  setHeroIcon(code);
}

/* ---------- Render 7-day forecast with SVG icons ---------- */
function render7DayForecast(data){
  const daily = data.daily;
  forecastWrap.innerHTML = "";
  if (!daily || !daily.time) { forecastWrap.innerHTML = "<div class='muted'>7-day forecast not available</div>"; return; }

  for (let i=0;i<daily.time.length;i++){
    const date = new Date(daily.time[i]);
    const dayLabel = i===0 ? "Today" : date.toLocaleDateString(undefined, { weekday: 'short' });
    const wcode = daily.weathercode[i];
    const iconId = mapCodeToIconId(wcode);
    const tmax = Math.round(daily.temperature_2m_max[i]);
    const tmin = Math.round(daily.temperature_2m_min[i]);
    const precip = Math.round(daily.precipitation_sum[i] ?? 0);

    const card = document.createElement("div");
    card.className = "forecast-card";
    card.innerHTML = `
      <div class="forecast-day">${escapeHtml(dayLabel)}</div>
      <div class="forecast-icon">
        <svg class="icon" aria-hidden="true"><use xlink:href="#${iconId}"></use></svg>
      </div>
      <div class="forecast-temp">${tmax}° / ${tmin}°</div>
      <div class="forecast-sub">Precip ${precip} mm</div>
    `;
    forecastWrap.appendChild(card);
  }
}

/* ---------- Suggestions ---------- */
function renderSuggestionsFromOpenMeteo(data){
  const daily = data.daily;
  if (!daily || !daily.weathercode){ suggestionsList.innerHTML = "<li>No suggestions available.</li>"; return; }
  const todayCode = daily.weathercode[0];
  const list = [];
  const rainCodes = new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);

  if (rainCodes.has(todayCode)){
    list.push("Rain expected today — suggestions:");
    list.push("• Carry umbrella / raincoat.");
    list.push("• Postpone sensitive outdoor work (spraying).");
    list.push("• Protect seedlings and equipment.");
  } else {
    list.push("Weather looks OK — suggestions:");
    list.push("• Good day for inspections and non-sensitive tasks.");
    list.push("• Plan spraying on a dry day in the 7-day window.");
  }
  suggestionsList.innerHTML = list.map(i => `<li>${escapeHtml(i)}</li>`).join("");
}

/* ---------- Hero icon & animation helpers ---------- */
function setHeroIcon(code){
  const iconId = mapCodeToIconId(code);
  heroIconWrap.innerHTML = `<svg class="icon" aria-hidden="true"><use xlink:href="#${iconId}"></use></svg>`;
}

function mapCodeToIconId(code){
  if (code === 0) return "icon-sun";
  if ([1,2].includes(code)) return "icon-cloud-sun";
  if (code === 3) return "icon-cloud";
  if ([45,48].includes(code)) return "icon-fog";
  if ([51,53,55,56,57,61,63,65,80,81,82].includes(code)) return "icon-rain";
  if ([95,96,99].includes(code)) return "icon-thunder";
  if ([71,73,75].includes(code)) return "icon-snow";
  return "icon-cloud";
}

function animateHeroByWeather(code){
  const hero = document.getElementById("weatherHero");
  hero.classList.remove("hero-sunny","hero-cloudy","hero-rain","hero-storm","hero-snow","hero-fog");
  if (code === 0) hero.classList.add("hero-sunny");
  else if ([1,2].includes(code)) hero.classList.add("hero-cloudy");
  else if (code === 3) hero.classList.add("hero-cloudy");
  else if ([45,48].includes(code)) hero.classList.add("hero-fog");
  else if ([51,53,55,61,63,65,80,81,82].includes(code)) hero.classList.add("hero-rain");
  else if ([95,96,99].includes(code)) hero.classList.add("hero-storm");
  else if ([71,73,75].includes(code)) hero.classList.add("hero-snow");
  else hero.classList.add("hero-cloudy");
}

/* ---------- Geolocation / StreetView ---------- */
function getMyLocation(){
  if (!navigator.geolocation){ alert("Geolocation not supported"); return; }
  showLoader("Getting your location…");
  navigator.geolocation.getCurrentPosition((pos)=>{
    hideLoader();
    setMarkerAndInfo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  }, (err)=>{ hideLoader(); alert("Could not get location: "+(err.message||err.code)); }, { timeout:12000 });
}

function toggleStreetView(){
  if (!currentPlace){ alert("Select a place first."); return; }
  isStreetViewVisible = !isStreetViewVisible;
  if (isStreetViewVisible){
    const svService = new google.maps.StreetViewService();
    const latlng = new google.maps.LatLng(currentPlace.lat, currentPlace.lng);
    showLoader("Loading Street View…");
    svService.getPanorama({ location: latlng, radius: 100 }, (data, status) => {
      hideLoader();
      if (status === google.maps.StreetViewStatus.OK){
        panorama = new google.maps.StreetViewPanorama(document.getElementById("map"));
        panorama.setPano(data.location.pano);
        panorama.setPov({ heading:270, pitch:0 });
        map.setStreetView(panorama);
      } else { alert("Street View not available here."); isStreetViewVisible=false; }
    });
  } else {
    if (map.getStreetView()) map.getStreetView().setVisible(false);
  }
}

/* ---------- Save / load / export ---------- */
function saveCurrentPlace(){
  if (!currentPlace){ alert("Select a place first."); return; }
  const name = prompt("Save as (name):", currentPlace.formatted || `Place ${new Date().toLocaleString()}`);
  if (!name) return;
  const arr = readSaved();
  arr.push({ id: Date.now(), name, lat: currentPlace.lat, lng: currentPlace.lng, formatted: currentPlace.formatted || "" });
  persistSaved(arr);
  populateSavedPlaces(false);
  alert("Saved!");
}

function populateSavedPlaces(openPanel=false){
  const arr = readSaved();
  if (!arr.length){ savedPlacesList.innerHTML = "<li class='muted'>No saved places</li>"; return; }
  savedPlacesList.innerHTML = arr.map(s => `
    <li>
      <div style="flex:1">
        <strong>${escapeHtml(s.name)}</strong><br>
        <small class="muted">${escapeHtml(s.formatted || `${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}`)}</small>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="btn" data-action="load" data-id="${s.id}">Load</button>
        <button class="btn outline" data-action="delete" data-id="${s.id}">Delete</button>
      </div>
    </li>
  `).join("");
  Array.from(savedPlacesList.querySelectorAll("button")).forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.id), action = btn.dataset.action;
      if (action === "load"){ const item = readSaved().find(x => x.id === id); if (item) setMarkerAndInfo({ lat: item.lat, lng: item.lng, formatted: item.formatted }); }
      else if (action === "delete"){ let arr = readSaved().filter(x => x.id !== id); persistSaved(arr); populateSavedPlaces(openPanel); }
    });
  });
}

function clearSavedPlaces(){ if (!confirm("Clear all saved places?")) return; localStorage.removeItem(STORAGE_KEY); populateSavedPlaces(false); }
function exportSavedPlaces(){ const arr = readSaved(); const blob = new Blob([JSON.stringify(arr,null,2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `saved_places_${Date.now()}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); }

/* ---------- Reset ---------- */
function resetMap(){ map.setCenter({ lat:22.5937, lng:78.9629 }); map.setZoom(5); marker.setPosition({ lat:22.5937, lng:78.9629 }); heroLocation.textContent="—"; heroTemp.textContent="—°C"; heroCond.textContent="—"; forecastWrap.innerHTML=""; suggestionsList.innerHTML="<li>Search or click the map to get weather & suggestions.</li>"; addressInput.value=""; currentPlace=null; }

/* ---------- Mapping helpers ---------- */
function mapOpenMeteoCodeToText(code){
  const m = {0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Depositing rime fog",51:"Light drizzle",53:"Moderate drizzle",55:"Dense drizzle",56:"Light freezing drizzle",57:"Dense freezing drizzle",61:"Slight rain",63:"Moderate rain",65:"Heavy rain",66:"Light freezing rain",67:"Heavy freezing rain",71:"Slight snow fall",73:"Moderate snow fall",75:"Heavy snow fall",80:"Slight rain showers",81:"Moderate rain showers",82:"Violent rain showers",95:"Thunderstorm",96:"Thunderstorm with slight hail",99:"Thunderstorm with heavy hail"};
  return m[code] || "Weather";
}

/* ---------- Kick off ---------- */
loadGoogleMaps();
