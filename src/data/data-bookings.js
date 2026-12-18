import { add, format, isWithinInterval, startOfDay } from "date-fns";

/**
 * Générateur de données de démonstration réalistes.
 *
 * Les dates sont calculées *relativement à aujourd'hui*, donc les données
 * restent toujours pertinentes : historique sur ~14 mois (pour les
 * graphiques et le modèle de prévision) + réservations futures sur ~5 mois.
 *
 * caractéristiques prises en compte :
 *  - saisonnalité (été, vacances de Noël, printemps)
 *  - week-ends plus demandés
 *  - vacances scolaires françaises (zones approx.)
 *  - durées de séjour variables (2 à 10 nuits)
 *  - occupation réelle des cabines (jamais 2 réservations en même temps)
 *  - date de création de la réservation cohérente (créée avant le séjour)
 *
 * Le générateur est déterministe (seed fixe) : les mêmes données sont
 * produites à chaque chargement de l'application.
 */

// ---------------------------------------------------------------------------
// Aléatoire déterministe (mulberry32) — même données à chaque rechargement
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261211);

const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------
const TODAY = startOfDay(new Date());

const daysAgo = (n) => add(TODAY, { days: n });

// `YYYY-MM-DDTHH:mm:ss.000` en heure locale (format attendu par Supabase)
const toLocalISO = (date, withTime = false) => {
  const base = format(date, "yyyy-MM-dd");
  if (!withTime) return `${base}T00:00:00.000`;
  return `${base}T${format(date, "HH")}:${format(date, "mm")}:00.000`;
};

// ---------------------------------------------------------------------------
// Contexte : cabines et invités disponibles (doivent correspondre aux seeds)
// ---------------------------------------------------------------------------
const CABINS = [
  { id: 1, maxCapacity: 2 },
  { id: 2, maxCapacity: 10 },
  { id: 3, maxCapacity: 4 },
  { id: 4, maxCapacity: 6 },
  { id: 5, maxCapacity: 6 },
  { id: 6, maxCapacity: 6 },
  { id: 7, maxCapacity: 2 },
  { id: 8, maxCapacity: 10 },
];

const NUM_GUESTS = 36;
// Chaque invité garde une "cabine préférée" -> réservations cohérentes
const GUEST_PREFERENCE = Array.from({ length: NUM_GUESTS }, () => pick(CABINS).id);

// ---------------------------------------------------------------------------
// Saisonnalité
// ---------------------------------------------------------------------------
// Probabilité qu'une cabine libre soit réservée un jour donné (0-1)
function demandFor(date) {
  const month = date.getMonth(); // 0 = janvier
  const weekday = date.getDay(); // 0 = dimanche

  let p = 0.16;

  // Haute saison (juillet / août)
  if (month === 6 || month === 7) p += 0.34;
  // Épaules (juin, septembre, mai)
  else if (month === 5 || month === 8) p += 0.22;
  else if (month === 4) p += 0.12;
  // Fêtes de fin d'année
  else if (month === 11) p += 0.18;
  // Vacances de printemps / hiver
  else if (month === 3) p += 0.14;
  else if (month === 1) p += 0.06;

  // Week-ends (départ vendredi / samedi)
  if (weekday === 5 || weekday === 6) p += 0.14;
  if (weekday === 4) p += 0.06;
  // Dimanche et lundi plus calmes
  if (weekday === 0 || weekday === 1) p -= 0.05;

  return Math.min(Math.max(p, 0.05), 0.9);
}

// Vacances scolaires françaises (approximation, zones confondues)
function isSchoolHoliday(date) {
  const year = date.getFullYear();
  const ranges = [
    // Hiver
    { start: new Date(year, 1, 8), end: new Date(year, 1, 24) },
    // Printemps
    { start: new Date(year, 3, 6), end: new Date(year, 3, 22) },
    // Été
    { start: new Date(year, 6, 6), end: new Date(year, 7, 24) },
    // Toussaint
    { start: new Date(year, 9, 19), end: new Date(year, 10, 3) },
    // Noël
    { start: new Date(year, 11, 19), end: new Date(year + 1, 0, 5) },
  ];
  return ranges.some(({ start, end }) =>
    isWithinInterval(date, { start, end })
  );
}

// Durée de séjour selon la saison
function stayLength(date) {
  const month = date.getMonth();
  const isHighSeason = month === 6 || month === 7;
  const isWeekend = [4, 5, 6].includes(date.getDay());

  if (isHighSeason) return randInt(4, 10);
  if (isWeekend) return chance(0.7) ? randInt(2, 4) : randInt(3, 7);
  return chance(0.6) ? randInt(2, 5) : randInt(5, 9);
}

// ---------------------------------------------------------------------------
// Observations réalistes (français / anglais, comme une vraie clientèle)
// ---------------------------------------------------------------------------
const OBSERVATIONS = [
  "",
  "",
  "",
  "",
  "Nous arriverons tard, vers minuit si possible.",
  "Mon épouse est allergique au gluten, petit-déjeuner sans gluten svp.",
  "Nous venons fêter notre anniversaire de mariage 🎉",
  "Nous voyageons avec notre petit chien, est-ce possible ?",
  "Un lit d'appoint serait nécessaire pour un des invités.",
  "Arrivée prévue vers 18h, merci de laisser la clé au coffre.",
  "We would love a cabin with the best view if available.",
  "Demande de lit bébé pour notre fille de 8 mois.",
  "Nous serons 2 voitures, y a-t-il un parking ?",
];

// ---------------------------------------------------------------------------
// Génération des réservations
// ---------------------------------------------------------------------------
function generateBookings() {
  const result = [];

  // Fenêtre : 14 mois d'historique -> 5 mois de réservations à venir
  const rangeStart = daysAgo(-420);
  const rangeEnd = daysAgo(150);

  // Occupation : cabinId -> Set de jours déjà pris (timestamp de minuit)
  const cabinBusy = new Map(CABINS.map((c) => [c.id, new Set()]));
  // Occupation des invités (évite qu'un invité soit à 2 endroits à la fois)
  const guestBusy = new Map();
  for (let i = 1; i <= NUM_GUESTS; i++) guestBusy.set(i, new Set());

  const dayKey = (d) => startOfDay(d).getTime();

  const totalDays = Math.round((rangeEnd - rangeStart) / 86400000);

  for (let offset = 0; offset < totalDays; offset++) {
    const date = add(rangeStart, { days: offset });

    for (const cabin of CABINS) {
      const key = dayKey(date);
      const busy = cabinBusy.get(cabin.id);
      if (busy.has(key)) continue;

      // Légère variation par cabine (les plus chères se vendent un peu moins)
      const cabinFactor = cabin.id === 8 || cabin.id === 6 ? 0.85 : 1;

      let probability = demandFor(date) * cabinFactor;
      if (isSchoolHoliday(date)) probability += 0.08;

      if (!chance(probability)) continue;

      // --- Séjour ---------------------------------------------------------
      const nights = stayLength(date);
      const startDate = date;
      const endDate = add(date, { days: nights });

      // Vérifie que toute la période est libre pour la cabine
      let free = true;
      for (let n = 0; n < nights; n++) {
        if (busy.has(dayKey(add(startDate, { days: n })))) {
          free = false;
          break;
        }
      }
      if (!free) continue;

      // --- Invité ---------------------------------------------------------
      const candidateGuests = [];
      for (let g = 1; g <= NUM_GUESTS; g++) {
        const guestDays = guestBusy.get(g);
        let available = true;
        for (let n = 0; n < nights; n++) {
          if (guestDays.has(dayKey(add(startDate, { days: n })))) {
            available = false;
            break;
          }
        }
        if (available) candidateGuests.push(g);
      }
      if (!candidateGuests.length) continue;

      // Favorise les invités ayant cette cabine en préférence
      const preferred = candidateGuests.filter(
        (g) => GUEST_PREFERENCE[g - 1] === cabin.id
      );
      const guestId =
        preferred.length && chance(0.55) ? pick(preferred) : pick(candidateGuests);

      // --- Occupation ------------------------------------------------------
      for (let n = 0; n < nights; n++) {
        busy.add(dayKey(add(startDate, { days: n })));
        guestBusy.get(guestId).add(dayKey(add(startDate, { days: n })));
      }

      // --- Détails ---------------------------------------------------------
      const numGuests = randInt(1, cabin.maxCapacity);
      const hasBreakfast = chance(0.55);
      const hasBabySitter = chance(0.12) && numGuests <= 6;
      const hasTransportVip = chance(0.45);

      // La réservation est créée entre 2 et 120 jours avant l'arrivée,
      // jamais dans le futur, avec une heure de journée réaliste.
      const leadDays = Math.min(randInt(2, 120), Math.max(2, offset + 1));
      const createdAt = add(startDate, {
        days: -leadDays,
        hours: randInt(0, 22),
        minutes: randInt(0, 59),
      });

      const isPastStay = endDate < TODAY;

      result.push({
        created_at: toLocalISO(createdAt, true),
        startDate: toLocalISO(startDate),
        endDate: toLocalISO(endDate),
        cabinId: cabin.id,
        guestId,
        hasBreakfast,
        hasBabySitter,
        hasTransportVip,
        observations: pick(OBSERVATIONS),
        isPaid: isPastStay ? true : chance(0.65),
        numGuests,
      });
    }
  }

  // Tri chronologique -> plus lisible dans le tableau de bord
  return result.sort(
    (a, b) => new Date(a.startDate) - new Date(b.startDate)
  );
}

export const bookings = generateBookings();
