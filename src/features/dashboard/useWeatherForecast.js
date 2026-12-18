import { useQuery } from "@tanstack/react-query";
import { format, addDays } from "date-fns";

// Coordonnées du resort (Tunisie - exemple, à adapter selon votre localisation)
// Tunisie (Tunis) : 36.8065, 10.1815
// Dolomites (Italie) : 46.5, 12.0
const RESORT_LATITUDE = 36.8065;
const RESORT_LONGITUDE = 10.1815;
const CACHE_DURATION = 6 * 60 * 60 * 1000; // 6 heures

export async function fetchWeatherForecast(days = 30) {
  const start = new Date();
  const endDate = addDays(start, days);

  const startStr = format(start, "yyyy-MM-dd");
  const endStr = format(endDate, "yyyy-MM-dd");
  
  const url = `https://api.open-meteo.com/v1/forecast?` +
    `latitude=${RESORT_LATITUDE}&longitude=${RESORT_LONGITUDE}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode` +
    `&start_date=${startStr}&end_date=${endStr}` +
    `&timezone=auto`;
  
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Erreur météo API: ${response.status}`);
  }
  
  return response.json();
}

export async function fetchHistoricalWeather(startDate, endDate) {
  const startStr = format(startDate, "yyyy-MM-dd");
  const endStr = format(endDate, "yyyy-MM-dd");
  
  const url = `https://archive-api.open-meteo.com/v1/archive?` +
    `latitude=${RESORT_LATITUDE}&longitude=${RESORT_LONGITUDE}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode` +
    `&start_date=${startStr}&end_date=${endStr}` +
    `&timezone=auto`;
  
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Erreur météo historique: ${response.status}`);
  }
  
  return response.json();
}

// Codes météo WMO - simplifiés pour le modèle
export const WEATHER_CODES = {
  0: "clear",           // Ciel dégagé
  1: "mainly_clear",    // Principalement dégagé
  2: "partly_cloudy",   // Partiellement nuageux
  3: "overcast",        // Couvert
  45: "fog",            // Brouillard
  48: "fog",            // Brouillard givrant
  51: "drizzle",        // Bruine légère
  53: "drizzle",        // Bruine modérée
  55: "drizzle",        // Bruine dense
  56: "drizzle",        // Bruine givrante légère
  57: "drizzle",        // Bruine givrante dense
  61: "rain",           // Pluie légère
  63: "rain",           // Pluie modérée
  65: "rain",           // Pluie forte
  66: "rain",           // Pluie givrante légère
  67: "rain",           // Pluie givrante forte
  71: "snow",           // Neige légère
  73: "snow",           // Neige modérée
  75: "snow",           // Neige forte
  77: "snow",           // Grains de neige
  80: "rain",           // Averses légères
  81: "rain",           // Averses modérées
  82: "rain",           // Averses violentes
  85: "snow",           // Averses de neige légères
  86: "snow",           // Averses de neige fortes
  95: "storm",          // Orage
  96: "storm",          // Orage avec grêle légère
  99: "storm",          // Orage avec grêle forte
};

export const weatherCodeToScore = (code) => {
  // Score 0-1 : 0 = météo idéale, 1 = météo très mauvaise
  const category = WEATHER_CODES[code] || "unknown";
  switch (category) {
    case "clear": return 0.0;
    case "mainly_clear": return 0.1;
    case "partly_cloudy": return 0.25;
    case "overcast": return 0.4;
    case "fog": return 0.5;
    case "drizzle": return 0.6;
    case "rain": return 0.8;
    case "snow": return 0.7; // Neige = peut-être bien pour chalets
    case "storm": return 1.0;
    default: return 0.5;
  }
};

// Normaliser température (0-1) : -10°C à 40°C
export const normalizeTemp = (temp) => {
  return Math.max(0, Math.min(1, (temp + 10) / 50));
};

// Normaliser précipitation (0-1) : 0 à 50mm/jour
export const normalizePrecip = (precip) => {
  return Math.max(0, Math.min(1, precip / 50));
};

export function useWeatherForecast(forecastDays = 30) {
  return useQuery({
    queryKey: ["weather-forecast", forecastDays, RESORT_LATITUDE, RESORT_LONGITUDE],
    queryFn: () => fetchWeatherForecast(forecastDays),
    staleTime: CACHE_DURATION,
    gcTime: CACHE_DURATION,
    retry: 2,
  });
}

export function useHistoricalWeather(startDate, endDate) {
  return useQuery({
    queryKey: ["weather-historical", startDate.toISOString(), endDate.toISOString()],
    queryFn: () => fetchHistoricalWeather(startDate, endDate),
    staleTime: 24 * 60 * 60 * 1000, // 24h pour historique
    gcTime: 7 * 24 * 60 * 60 * 1000,
    enabled: startDate && endDate && startDate < endDate,
    retry: 2,
  });
}

// Transformer données météo en features pour le modèle
export function processWeatherForModel(weatherData, targetDates) {
  if (!weatherData?.daily) return targetDates.map(() => ({
    tempMaxNorm: 0.5,
    tempMinNorm: 0.5,
    precipNorm: 0,
    weatherScore: 0.5,
  }));
  
  const { time, temperature_2m_max, temperature_2m_min, precipitation_sum, weathercode } = weatherData.daily;
  
  // Créer un map date -> index
  const dateToIndex = {};
  time.forEach((dateStr, i) => {
    dateToIndex[dateStr] = i;
  });
  
  return targetDates.map((date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const idx = dateToIndex[dateStr];
    
    if (idx !== undefined) {
      return {
        tempMaxNorm: normalizeTemp(temperature_2m_max[idx]),
        tempMinNorm: normalizeTemp(temperature_2m_min[idx]),
        precipNorm: normalizePrecip(precipitation_sum[idx] || 0),
        weatherScore: weatherCodeToScore(weathercode[idx]),
      };
    }
    
    // Fallback si date non trouvée
    return {
      tempMaxNorm: 0.5,
      tempMinNorm: 0.5,
      precipNorm: 0,
      weatherScore: 0.5,
    };
  });
}