// Weather App using Open-Meteo (no API key required)
// - Geocoding: https://geocoding-api.open-meteo.com/v1/search
// - Forecast:  https://api.open-meteo.com/v1/forecast
// Maps WMO weather codes to friendly text + emoji.

const els = {
  form: document.getElementById("search-form"),
  input: document.getElementById("city-input"),
  geoBtn: document.getElementById("geo-btn"),

  place: document.getElementById("place"),
  temp: document.getElementById("temp"),
  desc: document.getElementById("desc"),
  icon: document.getElementById("icon"),
  feels: document.getElementById("feels"),
  humidity: document.getElementById("humidity"),
  wind: document.getElementById("wind"),
  precip: document.getElementById("precip"),

  forecast: document.getElementById("forecast"),
  tpl: document.getElementById("forecast-item"),
};

const codeMap = new Map([
  [0, ["Clear sky", "☀️"]],
  [1, ["Mainly clear", "🌤️"]],
  [2, ["Partly cloudy", "⛅"]],
  [3, ["Overcast", "☁️"]],
  [45, ["Fog", "🌫️"]],
  [48, ["Depositing rime fog", "🌫️"]],
  [51, ["Light drizzle", "🌦️"]],
  [53, ["Moderate drizzle", "🌦️"]],
  [55, ["Dense drizzle", "🌧️"]],
  [56, ["Light freezing drizzle", "🌧️"]],
  [57, ["Dense freezing drizzle", "🌧️"]],
  [61, ["Slight rain", "🌧️"]],
  [63, ["Rain", "🌧️"]],
  [65, ["Heavy rain", "🌧️"]],
  [66, ["Light freezing rain", "🌧️"]],
  [67, ["Heavy freezing rain", "🌧️"]],
  [71, ["Slight snow fall", "🌨️"]],
  [73, ["Snow fall", "🌨️"]],
  [75, ["Heavy snow fall", "❄️"]],
  [77, ["Snow grains", "❄️"]],
  [80, ["Rain showers", "🌦️"]],
  [81, ["Heavy rain showers", "🌧️"]],
  [82, ["Violent rain showers", "⛈️"]],
  [85, ["Snow showers", "🌨️"]],
  [86, ["Heavy snow showers", "❄️"]],
  [95, ["Thunderstorm", "⛈️"]],
  [96, ["Thunderstorm with hail", "⛈️"]],
  [99, ["Thunderstorm with heavy hail", "⛈️"]],
]);

function fmtTemp(v){ return `${Math.round(v)}°C`; }
function fmtPct(v){ return `${Math.round(v)}%`; }
function fmtWind(v){ return `${Math.round(v)} km/h`; }
function fmtMM(v){ return `${(v ?? 0).toFixed(1)} mm`; }

async function geocodeCity(name){
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", name);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  const res = await fetch(url);
  if(!res.ok) throw new Error("Failed to geocode");
  const data = await res.json();
  if(!data.results || data.results.length === 0) throw new Error("City not found");
  const r = data.results[0];
  return {
    name: `${r.name}${r.admin1 ? ", " + r.admin1 : ""}, ${r.country_code}`,
    lat: r.latitude,
    lon: r.longitude,
  };
}

async function fetchWeather(lat, lon){
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat);
  url.searchParams.set("longitude", lon);
  url.searchParams.set("current", [
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "is_day",
    "precipitation",
    "weather_code",
    "wind_speed_10m",
  ].join(","));
  url.searchParams.set("daily", [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
    "windspeed_10m_max"
  ].join(","));
  url.searchParams.set("timezone", "auto");
  const res = await fetch(url);
  if(!res.ok) throw new Error("Failed to fetch weather");
  return res.json();
}

function weatherText(code){
  return codeMap.get(code) ?? ["N/A", "❔"];
}

function renderCurrent(placeName, current){
  const [desc, emoji] = weatherText(current.weather_code);
  els.place.textContent = placeName;
  els.temp.textContent = fmtTemp(current.temperature_2m);
  els.desc.textContent = desc;
  els.icon.textContent = emoji;
  els.feels.textContent = fmtTemp(current.apparent_temperature);
  els.humidity.textContent = fmtPct(current.relative_humidity_2m);
  els.wind.textContent = fmtWind(current.wind_speed_10m);
  els.precip.textContent = fmtMM(current.precipitation);
}

function renderForecast(daily){
  els.forecast.innerHTML = "";
  const days = daily.time.slice(0, 5);
  days.forEach((dateStr, i) => {
    const code = daily.weather_code[i];
    const tmax = daily.temperature_2m_max[i];
    const tmin = daily.temperature_2m_min[i];
    const [desc, emoji] = weatherText(code);

    const node = els.tpl.content.cloneNode(true);
    node.querySelector(".day__date").textContent =
      new Date(dateStr).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    node.querySelector(".day__icon").textContent = emoji;
    node.querySelector(".day__temps .hi").textContent = fmtTemp(tmax);
    node.querySelector(".day__temps .lo").textContent = fmtTemp(tmin);
    node.querySelector(".day__desc").textContent = desc;

    els.forecast.appendChild(node);
  });
}

async function loadByCity(name){
  setLoading(true);
  try{
    const loc = await geocodeCity(name);
    const data = await fetchWeather(loc.lat, loc.lon);
    renderCurrent(loc.name, data.current);
    renderForecast(data.daily);
  }catch(err){
    showError(err.message || "Something went wrong.");
  }finally{
    setLoading(false);
  }
}

async function loadByGeolocation(){
  if(!navigator.geolocation){
    showError("Geolocation not supported on this device.");
    return;
  }
  setLoading(true);
  navigator.geolocation.getCurrentPosition(async pos => {
    try{
      const { latitude: lat, longitude: lon } = pos.coords;
      // Reverse geocode (best-effort name)
      const placeName = await reverseName(lat, lon);
      const data = await fetchWeather(lat, lon);
      renderCurrent(placeName, data.current);
      renderForecast(data.daily);
    }catch(err){
      showError(err.message || "Could not get weather for your location.");
    }finally{
      setLoading(false);
    }
  }, err => {
    setLoading(false);
    showError(err.message || "Permission denied for location.");
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
}

async function reverseName(lat, lon){
  const url = new URL("https://geocoding-api.open-meteo.com/v1/reverse");
  url.searchParams.set("latitude", lat);
  url.searchParams.set("longitude", lon);
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  const res = await fetch(url);
  if(!res.ok) return `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`;
  const data = await res.json();
  if(!data.results || data.results.length === 0) return `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`;
  const r = data.results[0];
  return `${r.name}${r.admin1 ? ", " + r.admin1 : ""}, ${r.country_code}`;
}

function setLoading(isLoading){
  document.body.style.cursor = isLoading ? "progress" : "default";
  els.input.disabled = isLoading;
}

function showError(msg){
  els.place.textContent = "Oops!";
  els.temp.textContent = "—";
  els.desc.textContent = msg;
  els.icon.textContent = "⚠️";
  els.feels.textContent = "—";
  els.humidity.textContent = "—";
  els.wind.textContent = "—";
  els.precip.textContent = "—";
}

els.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = els.input.value.trim();
  if(q) loadByCity(q);
});

els.geoBtn.addEventListener("click", () => {
  loadByGeolocation();
});

// Initial load: try a popular city so the UI isn't empty
loadByCity("Mumbai");
