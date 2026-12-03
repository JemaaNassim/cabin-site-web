import { supabaseUrl } from "../services/supabase";
const imageUrl = `${supabaseUrl}/storage/v1/object/public/cabin-images/`;

export const cabins = [
  {
    name: "SereniCabin",
    maxCapacity: 2,
    regularPrice: 150,
    discount: 0,
    image: imageUrl + "cabin-001.jpg",
    description:
      " A peaceful retreat offering comfort and tranquility in nature.",
  },
  {
    name: "AquaLodge",
    maxCapacity: 10,
    regularPrice: 800,
    discount: 75,
    image: imageUrl + "cabin-002.jpg",
    description:
      "A stylish waterfront cabin, ideal for a peaceful and refreshing getaway.",
  },
  {
    name: "ZenHaven",
    maxCapacity: 4,
    regularPrice: 300,
    discount: 0,
    image: imageUrl + "cabin-003.jpg",
    description:
      "A serene space designed for ultimate relaxation and rejuvenation.",
  },
  {
    name: "NaturaPod",
    maxCapacity: 6,
    regularPrice: 500,
    discount: 50,
    image: imageUrl + "cabin-004.jpg",
    description:
      "A modern eco-friendly cabin blending seamlessly with the environment.",
  },
  {
    name: "Horizon Hut",
    maxCapacity: 6,
    regularPrice: 650,
    discount: 0,
    image: imageUrl + "cabin-005.jpg",
    description: " A stylish wooden cabin with breathtaking panoramic views.",
  },
  {
    name: "LumiLodge",
    maxCapacity: 6,
    regularPrice: 800,
    discount: 100,
    image: imageUrl + "cabin-006.jpg",
    description:
      "A bright and airy cabin with large windows to embrace natural light.",
  },
  {
    name: "SolHut",
    maxCapacity: 2,
    regularPrice: 140,
    discount: 20,
    image: imageUrl + "cabin-007.jpg",
    description: "A warm, sun-kissed cabin designed for cozy, intimate stays.",
  },
  {
    name: "EdenLodge",
    maxCapacity: 10,
    regularPrice: 1200,
    discount: 0,
    image: imageUrl + "cabin-008.jpg",
    description: "A luxurious yet cozy escape surrounded by lush greenery.",
  },
];
