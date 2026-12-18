import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import eslint from "vite-plugin-eslint";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    eslint({
      cache: false,
      include: [
        "./src/**/*.js",
        "./src/**/*.jsx",
        "./src/**/*.json",
      ],
      exclude: ["**/node_modules/**"],
    }),
    // PWA Configuration
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "robots.txt", "apple-touch-icon.png"],
      manifest: {
        name: "Cabin Escape Resort - Admin",
        short_name: "CabinAdmin",
        description: "Tableau de bord de gestion pour Cabin Escape Resort",
        theme_color: "#1e3a5f",
        background_color: "#f8fafc",
        display: "standalone",
        orientation: "portrait-primary",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: "/pwa-icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
        categories: ["business", "productivity"],
        shortcuts: [
          {
            name: "Tableau de bord",
            short_name: "Dashboard",
            description: "Voir les statistiques du resort",
            url: "/dashboard",
          },
          {
            name: "Réservations",
            short_name: "Bookings",
            description: "Gérer les réservations",
            url: "/bookings",
          },
          {
            name: "Chalets",
            short_name: "Cabins",
            description: "Gérer les chalets",
            url: "/cabins",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "weather-api",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 6 * 60 * 60, // 6 heures
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/date\.nager\.at\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "holidays-api",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 365 * 24 * 60 * 60, // 1 an
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-stylesheets",
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-webfonts",
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 365 * 24 * 60 * 60,
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: true,
        type: "module",
      },
    }),
  ],
  esbuild: {
    loader: "jsx",
  },
  optimizeDeps: {
    esbuildOptions: {
      target: "es2020",
    },
    // Pré-bundler ces deps pour éviter les chunks trop petits
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "@tanstack/react-query",
      "styled-components",
      "date-fns",
      "react-icons/hi2",
      "react-hot-toast",
    ],
  },
  build: {
    // Taille max warning (défaut 500kb)
    chunkSizeWarningLimit: 800,
    // Minification optimisée
    minify: "esbuild",
    // Source maps pour debug prod
    sourcemap: false,
    // Rollup options pour manual chunks
    rollupOptions: {
      output: {
        // Stratégie de chunking manuelle
        manualChunks: {
          // Vendor chunk - React ecosystem
          "vendor-react": [
            "react",
            "react-dom",
            "react-router-dom",
          ],
          // Vendor chunk - Data & State
          "vendor-data": [
            "@tanstack/react-query",
            "@tanstack/react-query-devtools",
          ],
          // Vendor chunk - UI & Styling
          "vendor-ui": [
            "styled-components",
            "react-hot-toast",
            "react-icons/hi2",
          ],
          // Vendor chunk - Utils
          "vendor-utils": [
            "date-fns",
            "recharts",
            "chart.js",
            "react-chartjs-2",
          ],
          // Vendor chunk - Supabase & Auth
          "vendor-backend": [
            "@supabase/supabase-js",
          ],
          // Vendor chunk - ML (TensorFlow)
          "vendor-ml": [
            "@tensorflow/tfjs",
            "regression",
          ],
          // Features chunk - Dashboard (lourd avec charts + ML)
          "feature-dashboard": [
            "./src/features/dashboard/BookingForecast.jsx",
            "./src/features/dashboard/useBookingForecast.js",
            "./src/features/dashboard/useWeatherForecast.js",
            "./src/features/dashboard/useHolidays.js",
            "./src/features/dashboard/SalesChart.jsx",
            "./src/features/dashboard/DurationChart.jsx",
            "./src/features/dashboard/Stats.jsx",
            "./src/features/dashboard/DashboardLayout.jsx",
          ],
          // Features chunk - Cabins
          "feature-cabins": [
            "./src/features/cabins/CabinTable.jsx",
            "./src/features/cabins/CreateCabinForm.jsx",
            "./src/features/cabins/useCabins.js",
            "./src/features/cabins/useCreateCabin.js",
            "./src/features/cabins/useEditCabin.js",
            "./src/features/cabins/useDeleteCabin.js",
          ],
          // Features chunk - Bookings
          "feature-bookings": [
            "./src/features/bookings/BookingTable.jsx",
            "./src/features/bookings/BookingDetail.jsx",
            "./src/features/bookings/BookingRow.jsx",
            "./src/features/bookings/useBookings.js",
            "./src/features/bookings/useBooking.js",
            "./src/features/bookings/useDeleteBooking.js",
          ],
          // Features chunk - Check-in/out
          "feature-checkin": [
            "./src/features/check-in-out/TodayActivity.jsx",
            "./src/features/check-in-out/useCheckin.js",
            "./src/features/check-in-out/useCheckout.js",
            "./src/features/check-in-out/useTodayActivity.js",
          ],
          // Features chunk - Auth
          "feature-auth": [
            "./src/features/authentication/LoginForm.jsx",
            "./src/features/authentication/SignupForm.jsx",
            "./src/features/authentication/UpdateUserDataForm.jsx",
            "./src/features/authentication/UpdatePasswordForm.jsx",
            "./src/features/authentication/useLogin.js",
            "./src/features/authentication/useSignup.js",
            "./src/features/authentication/useUpdateUser.js",
            "./src/features/authentication/useLogout.js",
            "./src/features/authentication/useUser.js",
          ],
          // UI Components chunk
          "ui-components": [
            "./src/ui/Table.jsx",
            "./src/ui/Modal.jsx",
            "./src/ui/Form.jsx",
            "./src/ui/Input.jsx",
            "./src/ui/Select.jsx",
            "./src/ui/Button.jsx",
            "./src/ui/TableOperations.jsx",
            "./src/ui/Pagination.jsx",
            "./src/ui/SortBy.jsx",
            "./src/ui/Filter.jsx",
          ],
        },
        // Nommage des chunks pour cache busting
        chunkFileNames: "assets/js/[name]-[hash].js",
        entryFileNames: "assets/js/[name]-[hash].js",
        assetFileNames: (assetInfo) => {
          const info = assetInfo.name.split(".");
          const ext = info[info.length - 1];
          if (/\.(png|jpe?g|gif|svg|webp|avif)$/.test(assetInfo.name)) {
            return `assets/images/[name]-[hash].${ext}`;
          }
          if (/\.(woff2?|eot|ttf|otf)$/.test(assetInfo.name)) {
            return `assets/fonts/[name]-[hash].${ext}`;
          }
          return `assets/[ext]/[name]-[hash].${ext}`;
        },
      },
    },
  },
  // En-têtes de sécurité servis par `vite preview` (production statique :
  // reporter les mêmes en-têtes dans la configuration de l'hébergeur).
  preview: {
    headers: {
      "Content-Security-Policy": [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://*.supabase.co",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.open-meteo.com https://date.nager.at",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; "),
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    },
  },
  // Optimisation serveur dev
  server: {
    hmr: {
      overlay: true,
    },
  },
});
