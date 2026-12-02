const $ = id => document.getElementById(id);

const searchForm = $("searchForm");
const cityInput = $("cityInput");
const searchError = $("searchError");
const citySuggestions = $("citySuggestions");
const loadingOverlay = $("loadingOverlay");
const weatherBackground = $("weatherBackground");

const themes = ["ocean", "sunset", "forest", "lavender", "rose", "midnight"];

const weatherCodes = {
    0: ["Clear Sky", "fa-sun"],
    1: ["Mainly Clear", "fa-cloud-sun"],
    2: ["Partly Cloudy", "fa-cloud-sun"],
    3: ["Overcast", "fa-cloud"],
    45: ["Fog", "fa-smog"],
    48: ["Rime Fog", "fa-smog"],
    51: ["Light Drizzle", "fa-cloud-rain"],
    53: ["Drizzle", "fa-cloud-rain"],
    55: ["Heavy Drizzle", "fa-cloud-showers-heavy"],
    56: ["Freezing Drizzle", "fa-cloud-rain"],
    57: ["Freezing Drizzle", "fa-cloud-rain"],
    61: ["Light Rain", "fa-cloud-rain"],
    63: ["Rain", "fa-cloud-showers-heavy"],
    65: ["Heavy Rain", "fa-cloud-showers-heavy"],
    66: ["Freezing Rain", "fa-cloud-rain"],
    67: ["Freezing Rain", "fa-cloud-rain"],
    71: ["Light Snow", "fa-snowflake"],
    73: ["Snow", "fa-snowflake"],
    75: ["Heavy Snow", "fa-snowflake"],
    77: ["Snow Grains", "fa-snowflake"],
    80: ["Rain Showers", "fa-cloud-showers-heavy"],
    81: ["Rain Showers", "fa-cloud-showers-heavy"],
    82: ["Heavy Showers", "fa-cloud-showers-heavy"],
    85: ["Snow Showers", "fa-snowflake"],
    86: ["Heavy Snow Showers", "fa-snowflake"],
    95: ["Thunderstorm", "fa-cloud-bolt"],
    96: ["Thunderstorm with Hail", "fa-cloud-bolt"],
    99: ["Heavy Thunderstorm", "fa-cloud-bolt"]
};

let locationRequestStarted = false;
let lastNominatimRequest = 0;
let currentParentLocation = "";

const AROTI = {
    name: "Aroti",
    country: "Pakistan",
    country_code: "PK",
    latitude: 30.63332,
    longitude: 72.27139,
    parentLocation: "Near Toba Tek Singh, Punjab"
};

const pakistanCities = [
    "Aroti",
    "Lahore",
    "Islamabad",
    "Karachi",
    "Rawalpindi",
    "Faisalabad",
    "Multan",
    "Peshawar",
    "Quetta",
    "Gujranwala",
    "Sialkot",
    "Hyderabad",
    "Sukkur",
    "Bahawalpur",
    "Sargodha",
    "Sheikhupura",
    "Jhang",
    "Dera Ghazi Khan",
    "Mardan",
    "Abbottabad",
    "Muzaffarabad",
    "Toba Tek Singh",
    "Rahim Yar Khan",
    "Sahiwal",
    "Okara",
    "Kasur",
    "Gujrat",
    "Chiniot",
    "Khanewal",
    "Vehari",
    "Pakpattan",
    "Lodhran",
    "Burewala",
    "Kamalia",
    "Gojra",
    "Chichawatni",
    "Jaranwala",
    "Mian Channu",
    "Shorkot",
    "Haripur",
    "Mansehra",
    "Swat",
    "Mingora",
    "Gilgit",
    "Skardu",
    "Gwadar",
    "Turbat",
    "Larkana",
    "Nawabshah",
    "Mirpur Khas",
    "Thatta",
    "Dadu",
    "Jacobabad",
    "Kohat",
    "Bannu",
    "Charsadda",
    "Nowshera",
    "Attock",
    "Jhelum",
    "Chakwal",
    "Mianwali",
    "Bhakkar",
    "Khushab",
    "Layyah",
    "Rajanpur",
    "Muzaffargarh",
    "Daska",
    "Narowal",
    "Wazirabad",
    "Hafizabad",
    "Muridke",
    "Taxila"
];

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "--";
}

function setHTML(id, value) {
    const element = $(id);
    if (element) element.innerHTML = value;
}

function getCondition(code) {
    return weatherCodes[code] || ["Unknown", "fa-cloud"];
}

function showLoading(show) {
    loadingOverlay?.classList.toggle("active", show);
}

function formatTime(value) {
    if (!value) return "--:--";

    const time = value.slice(11, 16);
    const [hour, minute] = time.split(":").map(Number);
    const suffix = hour >= 12 ? "PM" : "AM";
    const formattedHour = hour % 12 || 12;

    return `${formattedHour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function formatHour(value) {
    const hour = Number(value.slice(11, 13));
    const suffix = hour >= 12 ? "PM" : "AM";
    return `${hour % 12 || 12} ${suffix}`;
}

function formatDate(value) {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString("en-US", {
        weekday: "long",
        day: "numeric",
        month: "long"
    });
}

function normalizePlaceName(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");
}

function getEditDistance(first, second) {
    const matrix = Array.from(
        { length: second.length + 1 },
        (_, index) => [index]
    );

    for (let index = 0; index <= first.length; index++) {
        matrix[0][index] = index;
    }

    for (let row = 1; row <= second.length; row++) {
        for (let column = 1; column <= first.length; column++) {
            const cost = first[column - 1] === second[row - 1] ? 0 : 1;

            matrix[row][column] = Math.min(
                matrix[row - 1][column] + 1,
                matrix[row][column - 1] + 1,
                matrix[row - 1][column - 1] + cost
            );
        }
    }

    return matrix[second.length][first.length];
}

function getSimilarity(first, second) {
    if (!first || !second) return 0;

    const distance = getEditDistance(first, second);

    return 1 - distance / Math.max(first.length, second.length);
}

function getSuggestionThreshold(query) {
    if (query.length <= 3) return 0.90;
    if (query.length <= 5) return 0.74;
    return 0.70;
}

function getPlaceNames(place) {
    if (place.source === "nominatim") {
        const address = place.address || {};

        return [
            place.name,
            address.village,
            address.town,
            address.city,
            address.hamlet,
            address.municipality,
            address.suburb,
            address.county
        ].filter(Boolean);
    }

    return [place.name].filter(Boolean);
}

function rankPlaceMatches(query, places) {
    const normalizedQuery = normalizePlaceName(query);
    const threshold = getSuggestionThreshold(normalizedQuery);

    return places.map(place => {
        const names = getPlaceNames(place);
        let bestScore = 0;

        names.forEach(name => {
            const normalizedName = normalizePlaceName(name);
            let score = getSimilarity(normalizedQuery, normalizedName);

            if (normalizedName === normalizedQuery) {
                score = 1;
            } else if (
                normalizedName.startsWith(normalizedQuery) &&
                normalizedName.length - normalizedQuery.length <= 2
            ) {
                score = Math.max(score, 0.82);
            }

            bestScore = Math.max(bestScore, score);
        });

        return {
            ...place,
            matchScore: bestScore
        };
    })
    .filter(place => place.matchScore >= threshold)
    .sort((a, b) => b.matchScore - a.matchScore);
}

function getArotiSuggestion(query) {
    const normalized = normalizePlaceName(query);

    if (normalized.length < 3) return [];

    const similarity = getSimilarity(normalized, "aroti");

    if (similarity >= getSuggestionThreshold(normalized)) {
        return [{
            ...AROTI,
            matchScore: similarity,
            source: "known"
        }];
    }

    return [];
}

function getKnownCityMatch(query) {
    const normalizedQuery = normalizePlaceName(query);

    if (normalizedQuery.length < 4) return null;

    const matches = pakistanCities.map(name => ({
        name,
        score: getSimilarity(normalizedQuery, normalizePlaceName(name))
    })).sort((a, b) => b.score - a.score);

    const bestMatch = matches[0];

    if (!bestMatch || bestMatch.score < getSuggestionThreshold(normalizedQuery)) {
        return null;
    }

    return bestMatch.name;
}

function setWeatherBackground(code) {
    const condition = getCondition(code)[0].toLowerCase();

    weatherBackground?.classList.remove(
        "weather-sunny",
        "weather-cloudy",
        "weather-rainy",
        "weather-stormy",
        "weather-snowy",
        "weather-foggy"
    );

    let className = "weather-cloudy";

    if (condition.includes("clear")) className = "weather-sunny";
    else if (condition.includes("rain") || condition.includes("drizzle")) className = "weather-rainy";
    else if (condition.includes("thunder")) className = "weather-stormy";
    else if (condition.includes("snow")) className = "weather-snowy";
    else if (condition.includes("fog")) className = "weather-foggy";

    weatherBackground?.classList.add(className);
}

function getParentLocation(placeName, address = {}) {
    const primaryName = normalizePlaceName(placeName);

    const candidates = [
        address.city,
        address.town,
        address.municipality,
        address.county,
        address.state_district,
        address.state
    ];

    const parent = candidates.find(name =>
        name && normalizePlaceName(name) !== primaryName
    );

    const province = address.state || address.province || "";

    if (parent && province && normalizePlaceName(parent) !== normalizePlaceName(province)) {
        return `Near ${parent}, ${province}`;
    }

    if (parent) return `Near ${parent}`;
    if (province && normalizePlaceName(province) !== primaryName) {
        return `Located in ${province}`;
    }

    return "Pakistan";
}

async function searchOpenMeteo(city, signal) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=100&language=en&format=json&countryCode=PK`;

    const response = await fetch(url, { signal });

    if (!response.ok) {
        throw new Error("Open-Meteo search failed.");
    }

    const data = await response.json();

    return (data.results || []).filter(
        place => place.country_code === "PK"
    );
}

async function searchNominatim(city) {
    const elapsed = Date.now() - lastNominatimRequest;

    if (elapsed < 1100) {
        await new Promise(resolve => setTimeout(resolve, 1100 - elapsed));
    }

    lastNominatimRequest = Date.now();

    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&country=Pakistan&countrycodes=pk&limit=10&q=${encodeURIComponent(city)}`;

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Additional location search failed.");
    }

    const results = await response.json();

    return results.filter(
        place => place.address?.country_code === "pk"
    ).map(place => ({
        ...place,
        source: "nominatim"
    }));
}

function convertNominatimPlace(place) {
    const address = place.address || {};

    const placeName =
        address.village ||
        address.town ||
        address.city ||
        address.hamlet ||
        address.municipality ||
        address.suburb ||
        place.name;

    return {
        name: placeName,
        country: address.country || "Pakistan",
        country_code: "PK",
        latitude: Number(place.lat),
        longitude: Number(place.lon),
        parentLocation: getParentLocation(placeName, address)
    };
}

function convertOpenMeteoPlace(place) {
    return {
        ...place,
        parentLocation: getParentLocation(place.name, {
            city: place.admin2,
            state: place.admin1
        })
    };
}

async function findCorrectCity(city) {
    const correctedName = getKnownCityMatch(city);

    if (!correctedName) return null;

    if (normalizePlaceName(correctedName) === "aroti") {
        return AROTI;
    }

    try {
        const results = await searchOpenMeteo(correctedName);

        const match = results.find(place =>
            normalizePlaceName(place.name) === normalizePlaceName(correctedName)
        );

        if (match) {
            return convertOpenMeteoPlace(match);
        }

        if (results.length) {
            return convertOpenMeteoPlace(results[0]);
        }
    } catch (error) {
        console.warn("Corrected city search failed:", error);
    }

    try {
        const results = await searchNominatim(correctedName);

        if (results.length) {
            return convertNominatimPlace(results[0]);
        }
    } catch (error) {
        console.warn("Corrected city lookup failed:", error);
    }

    return null;
}

async function getCityCoordinates(city) {
    const searchedName = normalizePlaceName(city);

    if (searchedName === "aroti") {
        return AROTI;
    }

    let openMeteoResults = [];

    try {
        openMeteoResults = await searchOpenMeteo(city);
    } catch (error) {
        console.warn("Open-Meteo geocoding unavailable:", error);
    }

    const exactMatch = openMeteoResults.find(place =>
        normalizePlaceName(place.name) === searchedName
    );

    if (exactMatch) {
        return convertOpenMeteoPlace(exactMatch);
    }

    const openMeteoMatches = rankPlaceMatches(city, openMeteoResults);

    if (openMeteoMatches.length && openMeteoMatches[0].matchScore >= 0.74) {
        return convertOpenMeteoPlace(openMeteoMatches[0]);
    }

    try {
        const nominatimResults = await searchNominatim(city);

        const exactNominatim = nominatimResults.find(place =>
            getPlaceNames(place).some(name =>
                normalizePlaceName(name) === searchedName
            )
        );

        if (exactNominatim) {
            return convertNominatimPlace(exactNominatim);
        }

        const nominatimMatches = rankPlaceMatches(city, nominatimResults);

        if (nominatimMatches.length && nominatimMatches[0].matchScore >= 0.74) {
            return convertNominatimPlace(nominatimMatches[0]);
        }
    } catch (error) {
        console.warn("Nominatim search unavailable:", error);
    }

    const arotiMatches = getArotiSuggestion(city);

    if (arotiMatches.length) {
        return AROTI;
    }

    const correctedPlace = await findCorrectCity(city);

    if (correctedPlace) {
        return correctedPlace;
    }

    if (openMeteoMatches.length && openMeteoMatches[0].matchScore >= 0.70) {
        return convertOpenMeteoPlace(openMeteoMatches[0]);
    }

    throw new Error("Location not found. Please check the spelling and try again.");
}

async function reverseGeocode(latitude, longitude) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
        const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`;

        const response = await fetch(url, {
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error("Could not identify your location.");
        }

        const data = await response.json();

        if (data.countryCode !== "PK") {
            throw new Error("Your current location is outside Pakistan. Please search a Pakistani city.");
        }

        const placeName = data.city || data.locality || data.principalSubdivision || "Your Location";

        return {
            name: placeName,
            country: data.countryName || "Pakistan",
            latitude,
            longitude,
            parentLocation: getParentLocation(placeName, {
                city: data.city,
                town: data.locality,
                state: data.principalSubdivision
            })
        };
    } finally {
        clearTimeout(timeout);
    }
}

async function getWeather(latitude, longitude, placeName, country = "Pakistan") {
    const params = new URLSearchParams({
        latitude,
        longitude,
        timezone: "auto",
        forecast_days: "7",
        current: [
            "temperature_2m",
            "relative_humidity_2m",
            "apparent_temperature",
            "is_day",
            "precipitation",
            "weather_code",
            "cloud_cover",
            "pressure_msl",
            "wind_speed_10m",
            "wind_direction_10m",
            "uv_index",
            "visibility"
        ].join(","),
        hourly: [
            "temperature_2m",
            "apparent_temperature",
            "relative_humidity_2m",
            "precipitation_probability",
            "weather_code",
            "wind_speed_10m",
            "uv_index",
            "visibility"
        ].join(","),
        daily: [
            "weather_code",
            "temperature_2m_max",
            "temperature_2m_min",
            "sunrise",
            "sunset",
            "uv_index_max",
            "precipitation_probability_max",
            "daylight_duration",
            "moonrise",
            "moonset",
            "moon_phase"
        ].join(",")
    });

    const response = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params}`
    );

    if (!response.ok) {
        throw new Error("Weather data could not be loaded. Please try again.");
    }

    const data = await response.json();

    displayCurrentWeather(data, placeName, country);
    displayHourlyForecast(data);
    displayWeeklyForecast(data);
    displayWeatherDetails(data);
    displayAstronomy(data);
    displayLifestyleTips(data);

    saveRecentCity(placeName);
}

function displayCurrentWeather(data, placeName, country) {
    const current = data.current;
    const daily = data.daily;
    const condition = getCondition(current.weather_code);

    setText("cityName", placeName);
    setText("countryName", country);
    setText("parentLocation", currentParentLocation);
    setText("currentDate", formatDate(current.time));
    setText("temperature", `${Math.round(current.temperature_2m)}°`);
    setText("mainFeelsLike", `${Math.round(current.apparent_temperature)}°C`);
    setText("weatherCondition", condition[0]);
    setText("weatherDescription", `${condition[0]} conditions in ${placeName}`);
    setText("todayHigh", `${Math.round(daily.temperature_2m_max[0])}°`);
    setText("todayLow", `${Math.round(daily.temperature_2m_min[0])}°`);
    setText("latitude", Number(data.latitude).toFixed(2));
    setText("longitude", Number(data.longitude).toFixed(2));
    setText("localTime", formatTime(current.time));

    setHTML("mainWeatherIcon", `<i class="fa-solid ${condition[1]}"></i>`);

    setWeatherBackground(current.weather_code);

    setText(
        "weatherSummary",
        `${placeName} is currently experiencing ${condition[0].toLowerCase()} weather with a temperature of ${Math.round(current.temperature_2m)}°C. The wind speed is ${current.wind_speed_10m} km/h and humidity is ${current.relative_humidity_2m}%.`
    );
}

function displayHourlyForecast(data) {
    const container = $("hourlyForecast");
    if (!container) return;

    const hourly = data.hourly;
    const currentTime = data.current.time;

    let startIndex = hourly.time.findIndex(time => time >= currentTime);

    if (startIndex < 0) startIndex = 0;

    container.innerHTML = "";

    for (
        let i = startIndex;
        i < Math.min(startIndex + 24, hourly.time.length);
        i++
    ) {
        const condition = getCondition(hourly.weather_code[i]);

        const card = document.createElement("div");
        card.className = "hourly-card";

        card.innerHTML = `
            <span>${i === startIndex ? "Now" : formatHour(hourly.time[i])}</span>
            <i class="fa-solid ${condition[1]}"></i>
            <strong>${Math.round(hourly.temperature_2m[i])}°</strong>
            <small>${hourly.precipitation_probability[i] ?? 0}% rain</small>
        `;

        container.appendChild(card);
    }
}

function displayWeeklyForecast(data) {
    const container = $("weeklyForecast");
    if (!container) return;

    const daily = data.daily;

    container.innerHTML = "";

    daily.time.forEach((date, index) => {
        const condition = getCondition(daily.weather_code[index]);

        const [year, month, day] = date.split("-").map(Number);

        const dayName = index === 0
            ? "Today"
            : new Date(year, month - 1, day).toLocaleDateString("en-US", {
                weekday: "long"
            });

        const card = document.createElement("div");
        card.className = "weekly-day";

        card.innerHTML = `
            <strong>${dayName}</strong>
            <span>${date.slice(5)}</span>
            <i class="fa-solid ${condition[1]}"></i>
            <span class="condition-text">${condition[0]}</span>
            <strong>${Math.round(daily.temperature_2m_max[index])}° / ${Math.round(daily.temperature_2m_min[index])}°</strong>
            <small class="rain-chance">${daily.precipitation_probability_max[index] ?? 0}% rain</small>
        `;

        container.appendChild(card);
    });
}

function displayWeatherDetails(data) {
    const current = data.current;

    setText("humidity", `${current.relative_humidity_2m}%`);
    setText("windSpeed", `${current.wind_speed_10m} km/h`);
    setText("feelsLike", `${Math.round(current.apparent_temperature)}°C`);
    setText("uvIndex", current.uv_index);
    setText("pressure", `${Math.round(current.pressure_msl)} hPa`);
    setText("visibility", `${(current.visibility / 1000).toFixed(1)} km`);

    let uvDescription = "Low";

    if (current.uv_index >= 3 && current.uv_index < 6) {
        uvDescription = "Moderate";
    } else if (current.uv_index >= 6 && current.uv_index < 8) {
        uvDescription = "High";
    } else if (current.uv_index >= 8 && current.uv_index < 11) {
        uvDescription = "Very High";
    } else if (current.uv_index >= 11) {
        uvDescription = "Extreme";
    }

    setText("uvDescription", uvDescription);
}

function setAstronomyIcon(id, iconClass) {
    const element = $(id);
    if (!element) return;

    const parent = element.parentElement;
    if (!parent) return;

    let icon = parent.querySelector("i");

    if (!icon) {
        icon = document.createElement("i");
        element.before(icon);
    }

    icon.className = `fa-solid ${iconClass}`;
}

function displayAstronomy(data) {
    const daily = data.daily;

    setAstronomyIcon("sunrise", "fa-sun");
    setAstronomyIcon("sunset", "fa-moon");

    setText("sunrise", formatTime(daily.sunrise[0]));
    setText("sunset", formatTime(daily.sunset[0]));
    setText("moonrise", formatTime(daily.moonrise?.[0]));
    setText("moonset", formatTime(daily.moonset?.[0]));

    const duration = daily.daylight_duration[0];
    const hours = Math.floor(duration / 3600);
    const minutes = Math.floor((duration % 3600) / 60);

    setText("daylightDuration", `Daylight duration: ${hours}h ${minutes}m`);

    const phase = daily.moon_phase?.[0];
    let phaseName = "Unknown";

    if (phase !== undefined) {
        if (phase < 0.03 || phase > 0.97) phaseName = "New Moon";
        else if (phase < 0.22) phaseName = "Waxing Crescent";
        else if (phase < 0.28) phaseName = "First Quarter";
        else if (phase < 0.47) phaseName = "Waxing Gibbous";
        else if (phase < 0.53) phaseName = "Full Moon";
        else if (phase < 0.72) phaseName = "Waning Gibbous";
        else if (phase < 0.78) phaseName = "Last Quarter";
        else phaseName = "Waning Crescent";
    }

    setText("moonPhase", phaseName);
}

function displayLifestyleTips(data) {
    const container = $("lifestyleTips");
    if (!container) return;

    const current = data.current;
    const temperature = current.temperature_2m;
    const code = current.weather_code;
    const rainChance = data.daily.precipitation_probability_max[0] ?? 0;

    const tips = [];

    if (temperature >= 35) {
        tips.push([
            "fa-glass-water",
            "Stay Hydrated",
            "Drink water regularly and take breaks from direct sunlight."
        ]);
    } else if (temperature <= 12) {
        tips.push([
            "fa-shirt",
            "Stay Warm",
            "Wear comfortable warm clothing when going outside."
        ]);
    } else {
        tips.push([
            "fa-person-walking",
            "Outdoor Time",
            "The current temperature may be suitable for a comfortable walk."
        ]);
    }

    if (rainChance >= 40 || [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) {
        tips.push([
            "fa-umbrella",
            "Rain Alert",
            "Rain is possible. Consider carrying an umbrella when going out."
        ]);
    } else {
        tips.push([
            "fa-sun",
            "Sun Protection",
            "Consider sunscreen and sunglasses during sunny outdoor activities."
        ]);
    }

    if (current.uv_index >= 6) {
        tips.push([
            "fa-shield-sun",
            "UV Protection",
            "Try to limit direct sun exposure during peak sunlight hours."
        ]);
    } else {
        tips.push([
            "fa-leaf",
            "Fresh Air",
            "A little outdoor activity can be a refreshing break."
        ]);
    }

    container.innerHTML = tips.map(([icon, title, description]) => `
        <article class="tip-card">
            <i class="fa-solid ${icon}"></i>
            <h3>${title}</h3>
            <p>${description}</p>
        </article>
    `).join("");
}

function saveRecentCity(city) {
    let cities = JSON.parse(localStorage.getItem("weatherly_recent") || "[]");

    cities = [
        city,
        ...cities.filter(item => item.toLowerCase() !== city.toLowerCase())
    ].slice(0, 5);

    localStorage.setItem("weatherly_recent", JSON.stringify(cities));

    displayRecentCities();
}

function displayRecentCities() {
    const container = $("recentCities");
    if (!container) return;

    const cities = JSON.parse(localStorage.getItem("weatherly_recent") || "[]");

    container.innerHTML = "";

    cities.forEach(city => {
        const button = document.createElement("button");
        button.textContent = city;

        button.addEventListener("click", () => {
            cityInput.value = city;
            searchCity(city);
        });

        container.appendChild(button);
    });
}

function clearSuggestions() {
    if (citySuggestions) {
        citySuggestions.innerHTML = "";
        citySuggestions.style.display = "none";
    }
}

async function searchCity(city) {
    if (!city.trim()) {
        searchError.textContent = "Please enter a city or village name.";
        return;
    }

    showLoading(true);
    searchError.textContent = "";
    clearSuggestions();

    try {
        const place = await getCityCoordinates(city);

        currentParentLocation = place.parentLocation || "";

        await getWeather(
            place.latitude,
            place.longitude,
            place.name,
            place.country || "Pakistan"
        );

        cityInput.value = "";
    } catch (error) {
        searchError.textContent = error.message || "Something went wrong.";
    } finally {
        showLoading(false);
    }
}

searchForm?.addEventListener("submit", event => {
    event.preventDefault();
    searchCity(cityInput.value);
});

cityInput?.addEventListener("input", () => {
    clearSuggestions();
    searchError.textContent = "";
});

cityInput?.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        clearSuggestions();
    }
});

async function getCurrentLocation() {
    if (locationRequestStarted) return;
    locationRequestStarted = true;

    if (!navigator.geolocation) {
        searchError.textContent = "Your browser does not support location access. Please search a city.";
        locationRequestStarted = false;
        return;
    }

    showLoading(true);

    navigator.geolocation.getCurrentPosition(
        async position => {
            try {
                const place = await reverseGeocode(
                    position.coords.latitude,
                    position.coords.longitude
                );

                currentParentLocation = place.parentLocation || "";

                await getWeather(
                    place.latitude,
                    place.longitude,
                    place.name,
                    place.country
                );

                cityInput.value = "";
                searchError.textContent = "";
            } catch (error) {
                searchError.textContent = error.message || "Could not load your location weather.";
            } finally {
                showLoading(false);
                locationRequestStarted = false;
            }
        },
        error => {
            showLoading(false);
            locationRequestStarted = false;

            if (error.code === 1) {
                searchError.textContent = "Location permission denied. Search a Pakistani city to view its weather.";
            } else {
                searchError.textContent = "Could not detect your location. You can search a city instead.";
            }
        },
        {
            enableHighAccuracy: false,
            timeout: 8000,
            maximumAge: 600000
        }
    );
}

$("locationButton")?.addEventListener("click", () => {
    getCurrentLocation();
});

function applyTheme(theme) {
    if (!themes.includes(theme)) return;

    document.body.dataset.theme = theme;
    localStorage.setItem("weatherly_theme", theme);

    document.querySelectorAll(".theme-option").forEach(button => {
        button.classList.toggle("active", button.dataset.theme === theme);
    });
}

const savedTheme = localStorage.getItem("weatherly_theme") || "ocean";
applyTheme(savedTheme);

$("themeButton")?.addEventListener("click", event => {
    event.stopPropagation();
    $("themePanel")?.classList.toggle("active");
});

document.querySelectorAll(".theme-option").forEach(button => {
    button.addEventListener("click", () => {
        applyTheme(button.dataset.theme);
        $("themePanel")?.classList.remove("active");
    });
});

document.addEventListener("click", event => {
    if (!event.target.closest(".theme-wrapper")) {
        $("themePanel")?.classList.remove("active");
    }

    if (!event.target.closest(".search-form")) {
        clearSuggestions();
    }
});

$("hourlyScrollLeft")?.addEventListener("click", () => {
    $("hourlyForecast")?.scrollBy({
        left: -350,
        behavior: "smooth"
    });
});

$("hourlyScrollRight")?.addEventListener("click", () => {
    $("hourlyForecast")?.scrollBy({
        left: 350,
        behavior: "smooth"
    });
});

window.addEventListener("scroll", () => {
    $("backToTop")?.classList.toggle("active", window.scrollY > 400);
});

$("backToTop")?.addEventListener("click", () => {
    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
});

displayRecentCities();
getCurrentLocation();