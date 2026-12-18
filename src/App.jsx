import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Toaster } from "react-hot-toast";
import { Suspense, lazy } from "react";
import PropTypes from "prop-types";

import GlobalStyles from "./styles/GlobalStyles";
import AppLayout from "./ui/AppLayout";
import ProtectedRoute from "./ui/ProtectedRoute";
import { DarkModeProvider } from "./context/DarkModeContext";
import LoadingSpinner from "./ui/Spinner";

// Lazy-loaded pages (code splitting)
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Bookings = lazy(() => import("./pages/Bookings"));
const Booking = lazy(() => import("./pages/Booking"));
const Checkin = lazy(() => import("./pages/Checkin"));
const Cabins = lazy(() => import("./pages/Cabins"));
const Users = lazy(() => import("./pages/Users"));
const Settings = lazy(() => import("./pages/Settings"));
const Account = lazy(() => import("./pages/Account"));
const Login = lazy(() => import("./pages/Login"));
const Mfa = lazy(() => import("./pages/Mfa"));
const PageNotFound = lazy(() => import("./pages/PageNotFound"));

// Optimized QueryClient configuration
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Données considérées fraîches pendant 5 minutes
      staleTime: 5 * 60 * 1000,
      // Garder en cache 30 minutes après dernier subscriber
      gcTime: 30 * 60 * 1000,
      // Réessayer 2 fois en cas d'erreur
      retry: 2,
      // Délai exponentiel entre retries
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      // Ne pas refetch au focus de fenêtre (évite flicker)
      refetchOnWindowFocus: false,
      // Refetch si reconnexion réseau
      refetchOnReconnect: "always",
      // Ne pas refetch au montage si données fraîches
      refetchOnMount: "if-stale",
    },
    mutations: {
      retry: 1,
    },
  },
});

// Wrapper Suspense pour les pages lazy
function LazyPage({ children }) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      {children}
    </Suspense>
  );
}
LazyPage.propTypes = {
  children: PropTypes.node.isRequired,
};

function App() {
  return (
    <DarkModeProvider>
      <QueryClientProvider client={queryClient}>
        <ReactQueryDevtools initialIsOpen={false} />

        <GlobalStyles />
        <BrowserRouter>
          <Routes>
            {/* Routes publiques (sans layout) */}
            <Route path="login" element={<LazyPage><Login /></LazyPage>} />
            <Route path="mfa" element={<LazyPage><Mfa /></LazyPage>} />
            <Route path="*" element={<LazyPage><PageNotFound /></LazyPage>} />
            
            {/* Routes protégées (avec layout) */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate replace to="dashboard" />} />
              <Route path="dashboard" element={<LazyPage><Dashboard /></LazyPage>} />
              <Route path="bookings" element={<LazyPage><Bookings /></LazyPage>} />
              <Route path="bookings/:bookingId" element={<LazyPage><Booking /></LazyPage>} />
              <Route path="checkin/:bookingId" element={<LazyPage><Checkin /></LazyPage>} />
              <Route path="cabins" element={<LazyPage><Cabins /></LazyPage>} />
              <Route path="users" element={<LazyPage><Users /></LazyPage>} />
              <Route path="settings" element={<LazyPage><Settings /></LazyPage>} />
              <Route path="account" element={<LazyPage><Account /></LazyPage>} />
            </Route>
          </Routes>
        </BrowserRouter>

        <Toaster
          position="top-center"
          gutter={12}
          containerStyle={{ margin: "8px" }}
          toastOptions={{
            success: {
              duration: 3000,
            },
            error: {
              duration: 5000,
            },
            style: {
              fontSize: "16px",
              maxWidth: "500px",
              padding: "16px 24px",
              backgroundColor: "var(--color-grey-0)",
              color: "var(--color-grey-700)",
            },
          }}
        />
      </QueryClientProvider>
    </DarkModeProvider>
  );
}

export default App;
