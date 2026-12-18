import { useQuery } from "@tanstack/react-query";
import { getCurrentUser, isAdminUser } from "../../services/apiAuth";

export function useUser() {
  const { isLoading, data: user } = useQuery({
    queryKey: ["user"],
    queryFn: getCurrentUser,
  });

  return {
    isLoading,
    user,
    isAuthenticated: user?.role === "authenticated",
    isAdmin: isAuthenticatedUser(user),
  };
}

function isAuthenticatedUser(user) {
  return user?.role === "authenticated" && isAdminUser(user);
}
