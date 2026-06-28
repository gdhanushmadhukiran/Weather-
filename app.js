// State & DOM Anchors
const DOM = {
    input: document.getElementById('city-input'),
    searchBtn: document.getElementById('search-btn'),
    geoBtn: document.getElementById('geo-btn'),
    themeBtn: document.getElementById('theme-btn'),
    dashboard: document.getElementById('dashboard'),
    error: document.getElementById('error-toast'),
    recentChips: document.getElementById('recent-chips')
};

let RECENT_SEARCHES = JSON.parse(localStorage.getItem('aero_recent')) || [];

// WMO Weather Code Translator
const WMO_MAP = {
    0: { desc: "Clear Sky", icon: "☀️" },
    1: { desc: "Mainly Clear", icon: "🌤️" },
    2: { desc: "Partly Cloudy", icon: "⛅" },
    3: { desc: "Overcast", icon: "☁️" },
    45: { desc: "Foggy", icon: "🌫️" },
    51: { desc: "Drizzle", icon: "🌦️" },
    61: { desc: "Rain", icon: "🌧️" },
    71: { desc: "Snow", icon: "❄️" },
    95: { desc: "Thunderstorm", icon: "⚡" }
};

const getMeta = (code) => WMO_MAP[code] || { desc: "Variable", icon: "🌡️" };

// --- CORE ASYNC ENGINE ---

async function initSearch(city) {
    toggleLoading(true);
    hideError();

    try {
        // Chained Async Request 1: Resolve City Name to Lat/Lon
        const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&format=json`);
        if (!geoRes.ok) throw new Error("Geocoding network drop.");
        const geoData = await geoRes.json();

        if (!geoData.results || !geoData.results.length) {
            throw new Error(`Location "${city}" not found.`);
        }

        const { latitude, longitude, name, country } = geoData.results[0];
        await fetchWeatherData(latitude, longitude, `${name}, ${country}`);
        saveRecent(name);

    } catch (err) {
        triggerError(err.message);
    } finally {
        toggleLoading(false);
    }
}

async function fetchWeatherData(lat, lon, locationLabel) {
    const params = `current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&${params}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Weather server refused connection.");
    const data = await res.json();

    render(data, locationLabel);
}

// --- RENDER PIPELINE ---

function render(data, place) {
    const { current, daily } = data;
    const meta = getMeta(current.weather_code);

    document.getElementById('city-name').innerText = place;
    document.getElementById('current-date').innerText = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    document.getElementById('current-temp').innerText = Math.round(current.temperature_2m);
    document.getElementById('weather-desc').innerText = meta.desc;
    document.getElementById('weather-icon').innerText = meta.icon;

    document.getElementById('metric-wind').innerText = `${current.wind_speed_10m} km/h`;
    document.getElementById('metric-humidity').innerText = `${current.relative_humidity_2m}%`;
    document.getElementById('metric-feels').innerText = `${Math.round(current.apparent_temperature)}°C`;

    // Render 5-Day Slice
    const grid = document.getElementById('forecast-grid');
    grid.innerHTML = '';
    
    for (let i = 1; i <= 5; i++) {
        const dayMeta = getMeta(daily.weather_code[i]);
        const dayName = new Date(daily.time[i]).toLocaleDateString('en-US', { weekday: 'short' });
        
        grid.innerHTML += `
            <div class="day-card">
                <small>${dayName}</small>
                <span>${dayMeta.icon}</span>
                <strong>${Math.round(daily.temperature_2m_max[i])}°</strong>
                <small style="color:var(--text-muted)">${Math.round(daily.temperature_2m_min[i])}°</small>
            </div>
        `;
    }

    DOM.dashboard.classList.remove('hidden');
}

// --- ERROR & UI STORAGE MANAGERS ---

function triggerError(msg) {
    DOM.error.innerText = `⚠️ ${msg}`;
    DOM.error.classList.remove('hidden');
    DOM.dashboard.classList.add('hidden');
}

function hideError() { DOM.error.classList.add('hidden'); }

function toggleLoading(isLoading) {
    DOM.searchBtn.innerText = isLoading ? "..." : "Search";
    DOM.searchBtn.disabled = isLoading;
}

function saveRecent(city) {
    if (!RECENT_SEARCHES.includes(city)) {
        RECENT_SEARCHES.unshift(city);
        if (RECENT_SEARCHES.length > 5) RECENT_SEARCHES.pop();
        localStorage.setItem('aero_recent', JSON.stringify(RECENT_SEARCHES));
        renderRecents();
    }
}

function renderRecents() {
    DOM.recentChips.innerHTML = '';
    RECENT_SEARCHES.forEach(city => {
        const chip = document.createElement('div');
        chip.className = 'chip';
        chip.innerText = city;
        chip.onclick = () => initSearch(city);
        DOM.recentChips.appendChild(chip);
    });
}

// --- LISTENERS ---

DOM.searchBtn.addEventListener('click', () => {
    const val = DOM.input.value.trim();
    if (val) initSearch(val);
});

DOM.input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && DOM.input.value.trim()) initSearch(DOM.input.value.trim());
});

DOM.geoBtn.addEventListener('click', () => {
    navigator.geolocation.getCurrentPosition(
        pos => fetchWeatherData(pos.coords.latitude, pos.coords.longitude, "Your Location"),
        err => triggerError("Geolocation permission denied.")
    );
});

DOM.themeBtn.addEventListener('click', () => {
    const root = document.documentElement;
    const isDark = root.getAttribute('data-theme') === 'dark';
    root.setAttribute('data-theme', isDark ? 'light' : 'dark');
    DOM.themeBtn.innerText = isDark ? "🌙" : "☀️";
});

// Boot
renderRecents();
initSearch("Tokyo");
