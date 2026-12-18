import { supabaseUrl } from "../services/supabase";
const imageUrl = `${supabaseUrl}/storage/v1/object/public/cabin-images/`;

/**
 * Cabines de démonstration (8 unités).
 * Les capacités doivent rester synchronisées avec CABINS
 * dans src/data/data-bookings.js.
 */
export const cabins = [
  {
    name: "SereniCabin",
    maxCapacity: 2,
    regularPrice: 150,
    discount: 0,
    image: imageUrl + "cabin-001.jpg",
    description:
      "Un refuge paisible pour deux, niché au cœur de la nature. Lit king-size, terrasse privative et vue dégagée sur la forêt : l'endroit idéal pour une escapade à deux, loin du bruit.",
  },
  {
    name: "AquaLodge",
    maxCapacity: 10,
    discount: 75,
    regularPrice: 800,
    image: imageUrl + "cabin-002.jpg",
    description:
      "Grande cabine en bord d'eau, pensée pour les familles et les groupes. Espace de vie ouvert, cuisine équipée et ponton privé pour profiter du coucher de soleil sur l'eau.",
  },
  {
    name: "ZenHaven",
    maxCapacity: 4,
    discount: 0,
    regularPrice: 300,
    image: imageUrl + "cabin-003.jpg",
    description:
      "Un cocon apaisant de 4 personnes, aux matières naturelles et à la lumière douce. Idéal pour se ressourcer : yoga sur la terrasse, bain nordique et silence garanti.",
  },
  {
    name: "NaturaPod",
    maxCapacity: 6,
    discount: 50,
    regularPrice: 500,
    image: imageUrl + "cabin-004.jpg",
    description:
      "Cabine éco-responsable qui se fond dans le paysage. Isolation naturelle, énergie solaire et grandes baies vitrées pour admirer la nature sans la déranger.",
  },
  {
    name: "Horizon Hut",
    maxCapacity: 6,
    discount: 0,
    regularPrice: 650,
    image: imageUrl + "cabin-005.jpg",
    description:
      "Une cabine en bois avec une vue panoramique à 180°. Le salon s'ouvre entièrement sur la vallée : parfait pour un séjour entre amis ou en famille, été comme hiver.",
  },
  {
    name: "LumiLodge",
    maxCapacity: 6,
    discount: 100,
    regularPrice: 800,
    image: imageUrl + "cabin-006.jpg",
    description:
      "Lumineuse et aérée, cette cabine joue la carte des grandes fenêtres et des volumes ouverts. Six couchages confortables, cheminée centrale et mezzanine pour les enfants.",
  },
  {
    name: "SolHut",
    maxCapacity: 2,
    discount: 20,
    regularPrice: 140,
    image: imageUrl + "cabin-007.jpg",
    description:
      "Petite cabine chaleureuse baignée de soleil, parfaite pour une parenthèse intime. Coin lecture, lit douillet et terrasse plein sud pour les petits déjeuners au soleil.",
  },
  {
    name: "EdenLodge",
    maxCapacity: 10,
    discount: 0,
    regularPrice: 1200,
    image: imageUrl + "cabin-008.jpg",
    description:
      "Le lodge signature du domaine : 10 couchages, jardin privatif luxuriant, spa et service haut de gamme. Conçu pour les grandes occasions et les séjours d'exception.",
  },
];
