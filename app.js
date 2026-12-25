/* ============================================================
   CLIMA AGORA — JavaScript puro + API Open-Meteo (grátis)
   ============================================================ */

(function () {
  "use strict";

  /* ===================== CONSTANTES ===================== */

  const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
  const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

  /* códigos meteorológicos WMO → texto e ícone (pt-BR) */
  const WMO = {
    0: ["Céu limpo", "☀️"],
    1: ["Predominantemente limpo", "🌤️"],
    2: ["Parcialmente nublado", "⛅"],
    3: ["Nublado", "☁️"],
    45: ["Nevoeiro", "🌫️"],
    48: ["Nevoeiro com geada", "🌫️"],
    51: ["Garoa fraca", "🌦️"],
    53: ["Garoa", "🌦️"],
    55: ["Garoa forte", "🌧️"],
    56: ["Garoa congelante", "🌧️"],
    57: ["Garoa congelante forte", "🌧️"],
    61: ["Chuva fraca", "🌦️"],
    63: ["Chuva", "🌧️"],
    65: ["Chuva forte", "🌧️"],
    66: ["Chuva congelante", "🌧️"],
    67: ["Chuva congelante forte", "🌧️"],
    71: ["Neve fraca", "🌨️"],
    73: ["Neve", "🌨️"],
    75: ["Neve forte", "❄️"],
    77: ["Grãos de neve", "❄️"],
    80: ["Pancadas de chuva", "🌦️"],
    81: ["Pancadas de chuva", "🌧️"],
    82: ["Pancadas fortes", "⛈️"],
    85: ["Pancadas de neve", "🌨️"],
    86: ["Pancadas de neve fortes", "❄️"],
    95: ["Trovoada", "⛈️"],
    96: ["Trovoada com granizo", "⛈️"],
    99: ["Trovoada forte com granizo", "⛈️"],
  };

  const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

  const DEFAULT_CITY = {
    name: "Santana de Parnaíba",
    admin1: "São Paulo",
    country: "Brasil",
    latitude: -23.4436,
    longitude: -46.9167,
  };

  const LS_KEY = "clima_app_city";

  /* ===================== ELEMENTOS ===================== */

  const $ = (id) => document.getElementById(id);
  const el = {
    form: $("search-form"),
    input: $("search-input"),
    suggestions: $("suggestions"),
    loading: $("loading"),
    error: $("error"),
    errorMsg: $("error-msg"),
    retry: $("error-retry"),
    content: $("content"),
    place: $("place"),
    updated: $("updated"),
    nowIco: $("now-ico"),
    nowTemp: $("now-temp"),
    nowCond: $("now-cond"),
    nowFeels: $("now-feels"),
    nowMaxMin: $("now-maxmin"),
    nowHumidity: $("now-humidity"),
    nowWind: $("now-wind"),
    forecast: $("forecast-list"),
  };

  /* ===================== ESTADO ===================== */

  let debounceTimer = null;
  let suggestIndex = -1;
  let currentSuggestions = [];
  let lastCity = loadCity();

  /* ===================== HELPERS ===================== */

  function loadCity() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : DEFAULT_CITY;
    } catch (e) {
      return DEFAULT_CITY;
    }
  }

  function saveCity(city) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(city));
    } catch (e) {
      /* sem localStorage, segue o baile */
    }
  }

  const wmo = (code) => WMO[code] || ["Condição desconhecida", "🌡️"];

  function fmtTemp(n) {
    return Math.round(n) + "°";
  }

  function show(state) {
    el.loading.hidden = state !== "loading";
    el.error.hidden = state !== "error";
    el.content.hidden = state !== "content";
  }

  /* ===================== BUSCA DE CIDADES (geocoding) ===================== */

  async function fetchCities(query) {
    const url =
      GEO_URL + "?name=" + encodeURIComponent(query) + "&count=5&language=pt&format=json";
    const res = await fetch(url);
    if (!res.ok) throw new Error("geocoding http " + res.status);
    const data = await res.json();
    return data.results || [];
  }

  function renderSuggestions(list) {
    currentSuggestions = list;
    suggestIndex = -1;

    if (!list.length) {
      el.suggestions.innerHTML = '<li class="empty">Nenhuma cidade encontrada</li>';
      el.suggestions.hidden = false;
      return;
    }

    el.suggestions.innerHTML = list
      .map(
        (c, i) =>
          "<li data-i='" + i + "'><b>" +
          escapeHtml(c.name) +
          "</b><span>" +
          escapeHtml([c.admin1, c.country].filter(Boolean).join(", ")) +
          "</span></li>"
      )
      .join("");
    el.suggestions.hidden = false;
  }

  function hideSuggestions() {
    el.suggestions.hidden = true;
    suggestIndex = -1;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
    );
  }

  async function onInput() {
    const q = el.input.value.trim();
    clearTimeout(debounceTimer);

    if (q.length < 2) {
      hideSuggestions();
      return;
    }

    debounceTimer = setTimeout(async () => {
      try {
        const list = await fetchCities(q);
        /* só mostra se o usuário não mudou o texto no meio da busca */
        if (el.input.value.trim() === q) renderSuggestions(list);
      } catch (e) {
        hideSuggestions();
      }
    }, 350);
  }

  /* navegação por teclado nas sugestões */
  function onInputKeydown(e) {
    if (el.suggestions.hidden || !currentSuggestions.length) {
      if (e.key === "Enter") e.preventDefault();
      return;
    }

    const items = el.suggestions.querySelectorAll("li[data-i]");

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      suggestIndex += e.key === "ArrowDown" ? 1 : -1;
      if (suggestIndex < 0) suggestIndex = items.length - 1;
      if (suggestIndex >= items.length) suggestIndex = 0;
      items.forEach((li, i) => li.classList.toggle("active", i === suggestIndex));
      items[suggestIndex].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = suggestIndex >= 0 ? suggestIndex : 0;
      pickCity(currentSuggestions[chosen]);
    } else if (e.key === "Escape") {
      hideSuggestions();
    }
  }

  function pickCity(city) {
    if (!city) return;
    hideSuggestions();
    el.input.value = "";
    loadWeather(city);
  }

  /* ===================== DADOS DO TEMPO ===================== */

  async function fetchWeather(city) {
    const params = new URLSearchParams({
      latitude: city.latitude,
      longitude: city.longitude,
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min",
      timezone: "auto",
      forecast_days: "5",
    });

    const res = await fetch(WEATHER_URL + "?" + params.toString());
    if (!res.ok) throw new Error("forecast http " + res.status);
    return res.json();
  }

  async function loadWeather(city) {
    show("loading");

    try {
      const data = await fetchWeather(city);
      render(city, data);
      saveCity(city);
      show("content");
    } catch (e) {
      el.errorMsg.textContent =
        e.message && e.message.includes("http")
          ? "A API do tempo não respondeu. Tente de novo em instantes."
          : "Não consegui carregar o tempo. Verifique sua internet.";
      show("error");
    }
  }

  function render(city, data) {
    const cur = data.current;
    const daily = data.daily;

    /* --- topo --- */
    const region = [city.admin1, city.country].filter(Boolean).join(", ");
    el.place.textContent = city.name + (region ? " · " + region : "");

    const now = new Date();
    el.updated.textContent =
      "Atualizado agora (" +
      String(now.getHours()).padStart(2, "0") +
      ":" +
      String(now.getMinutes()).padStart(2, "0") +
      ")";

    /* --- condição atual --- */
    const [condText, condIco] = wmo(cur.weather_code);
    const isNight = cur.is_day === 0;
    const nightIco = isNight && cur.weather_code <= 2 ? "🌙" : condIco;

    el.nowIco.textContent = nightIco;
    el.nowTemp.textContent = Math.round(cur.temperature_2m);
    el.nowCond.textContent = condText + (isNight ? " · noite" : "");
    el.nowFeels.textContent = fmtTemp(cur.apparent_temperature);
    el.nowMaxMin.textContent =
      fmtTemp(daily.temperature_2m_max[0]) + " / " + fmtTemp(daily.temperature_2m_min[0]);
    el.nowHumidity.textContent = Math.round(cur.relative_humidity_2m) + "%";
    el.nowWind.textContent = Math.round(cur.wind_speed_10m) + " km/h";

    /* --- previsão de 5 dias --- */
    /* data local (não UTC, senão depois das 21h o "Hoje" anda de linha) */
    const hoje = new Date();
    const hojeStr =
      hoje.getFullYear() +
      "-" +
      String(hoje.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(hoje.getDate()).padStart(2, "0");
    const hojeIdx = daily.time.findIndex((d) => d === hojeStr);

    el.forecast.innerHTML = daily.time
      .map((dateStr, i) => {
        const d = new Date(dateStr + "T12:00:00");
        const isToday = i === (hojeIdx === -1 ? 0 : hojeIdx);
        const dayName = isToday ? "Hoje" : DIAS[d.getDay()];
        const fullDay = DIAS_LONGOS[d.getDay()];
        const [text, ico] = wmo(daily.weather_code[i]);

        return (
          "<li>" +
          '<span class="day">' + dayName + "<small>" + fullDay + "</small></span>" +
          '<span class="ico" title="' + escapeHtml(text) + '">' + ico + "</span>" +
          '<span class="temps"><b>' + fmtTemp(daily.temperature_2m_max[i]) +
          "</b> / " + fmtTemp(daily.temperature_2m_min[i]) + "</span>" +
          "</li>"
        );
      })
      .join("");
  }

  /* ===================== EVENTOS ===================== */

  el.form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(debounceTimer);

    const q = el.input.value.trim();
    if (!q) return;

    (async () => {
      try {
        const list = await fetchCities(q);
        if (list.length) pickCity(list[0]);
        else {
          el.errorMsg.textContent = 'Não encontrei a cidade "' + q + '".';
          show("error");
        }
      } catch (err) {
        el.errorMsg.textContent = "Erro ao buscar cidade. Tente de novo.";
        show("error");
      }
    })();
  });

  el.input.addEventListener("input", onInput);
  el.input.addEventListener("keydown", onInputKeydown);

  el.suggestions.addEventListener("mousedown", (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) {
      e.preventDefault();
      pickCity(currentSuggestions[Number(li.dataset.i)]);
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search")) hideSuggestions();
  });

  el.retry.addEventListener("click", () => loadWeather(lastCity));

  /* ===================== INÍCIO ===================== */

  loadWeather(lastCity);
})();
