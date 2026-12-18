import styled from "styled-components";
import { useUser } from "../features/authentication/useUser";
import Spinner from "./Spinner";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAssuranceLevel } from "../services/apiMfa";
import PropTypes from "prop-types";

const FullPage = styled.div`
  height: 100vh;
  background-color: var(--color-grey-50);
  display: flex;
  align-items: center;
  justify-content: center;
`;

function ProtectedRoute({ children }) {
  const navigate = useNavigate();

  const { isLoading, isAuthenticated, isAdmin, user } = useUser();

  const { data: assurance, isLoading: assuranceLoading } = useQuery({
    queryKey: ["mfa-assurance", user?.id],
    queryFn: getAssuranceLevel,
    enabled: isAuthenticated,
    staleTime: 0,
  });

  const mfaRequired =
    assurance?.nextLevel === "aal2" && assurance?.currentLevel !== "aal2";

  useEffect(
    function () {
      if (isLoading) return;
      if (!isAuthenticated || !isAdmin) {
        navigate("/login");
        return;
      }
      if (mfaRequired) navigate("/mfa");
    },
    [isAuthenticated, isAdmin, isLoading, mfaRequired, navigate]
  );

  if (isLoading) {
    return (
      <FullPage>
        <Spinner />
      </FullPage>
    );
  }

  if (!isAuthenticated || !isAdmin) return null;

  if (assuranceLoading || mfaRequired) {
    return (
      <FullPage>
        <Spinner />
      </FullPage>
    );
  }

  return children;
}

ProtectedRoute.propTypes = {
  children: PropTypes.node.isRequired,
};

export default ProtectedRoute;
