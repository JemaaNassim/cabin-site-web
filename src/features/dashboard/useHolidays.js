import { useQuery } from "@tanstack/react-query";
import { format, addDays } from "date-fns";

const TUNISIA_COUNTRY_CODE = "TN";
const CACHE_KEY = "tn-holidays-cache-v2";
const CACHE_DURATION = 365 * 24 * 60 * 60 * 1000; // 1 an

// Récupérer les années couvertes par les données de réservation
const getYearsFromBookings = (bookings) => {
  if (!bookings?.length) return [new Date().getFullYear()];
  const years = new Set();
  bookings.forEach((b) => {
    const year = new Date(b.created_at).getFullYear();
    years.add(year - 1); // Historique à cheval sur l'année précédente
    years.add(year);
    years.add(year + 1); // Pour prévisions futures
  });
  return Array.from(years).sort((a, b) => a - b);
};

// Vérifier si une date est un jour férié
export const isHoliday = (date, holidays) => {
  if (!holidays?.length) return false;
  const dateStr = format(date, "yyyy-MM-dd");
  return holidays.some((h) => h.date === dateStr);
};

// Vérifier si une date est une veille de jour férié
export const isHolidayEve = (date, holidays) => {
  if (!holidays?.length) return false;
  return isHoliday(addDays(date, 1), holidays);
};

// Vacances scolaires tunisiennes (approximation indicative)
export const isSchoolHoliday = (date) => {
  const month = date.getMonth(); // 0-11
  const day = date.getDate();

  // Vacances d'été : début juillet → mi-septembre
  if (month === 6) return true; // juillet
  if (month === 7) return true; // août
  if (month === 8 && day <= 14) return true; // septembre

  // Vacances d'hiver : ~20 décembre → ~2 janvier
  if (month === 11 && day >= 20) return true; // décembre
  if (month === 0 && day <= 2) return true; // janvier

  // Vacances de printemps : ~dernière semaine de mars
  if (month === 2 && day >= 22) return true; // mars

  return false;
};

async function fetchHolidaysForYear(year) {
  const response = await fetch(
    `https://date.nager.at/api/v3/PublicHolidays/${year}/${TUNISIA_COUNTRY_CODE}`
  );
  
  if (!response.ok) {
    throw new Error(`Erreur API jours fériés ${year}: ${response.status}`);
  }
  
  return response.json();
}

export function useHolidays(bookings) {
  const years = getYearsFromBookings(bookings);
  
  return useQuery({
    queryKey: ["holidays", years],
    queryFn: async () => {
      // Vérifier le cache localStorage
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < CACHE_DURATION) {
          return data;
        }
      }
      
      // Fetcher pour chaque année
      const allHolidays = [];
      for (const year of years) {
        try {
          const holidays = await fetchHolidaysForYear(year);
          allHolidays.push(...holidays);
        } catch (error) {
          console.warn(`Impossible de charger les jours fériés ${year}:`, error);
        }
      }
      
      // Mettre en cache
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        data: allHolidays,
        timestamp: Date.now(),
      }));
      
      return allHolidays;
    },
    staleTime: CACHE_DURATION,
    gcTime: CACHE_DURATION,
    enabled: years.length > 0,
  });
}

// Hook pour obtenir les features de jours fériés pour une liste de dates
export function buildHolidayFeatures(dates, holidays) {
  return dates.map((date) => ({
    isHoliday: isHoliday(date, holidays) ? 1 : 0,
    isHolidayEve: isHolidayEve(date, holidays) ? 1 : 0,
    isSchoolHoliday: isSchoolHoliday(date) ? 1 : 0,
    isWeekend: [0, 6].includes(date.getDay()) ? 1 : 0,
  }));
}

// Conservé pour compatibilité : même comportement, sans état React
export function useHolidayFeatures(dates, holidays) {
  return buildHolidayFeatures(dates, holidays);
}