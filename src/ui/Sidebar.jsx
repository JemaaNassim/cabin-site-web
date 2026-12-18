import styled from "styled-components";
import Logo from "./Logo";
import MainNav from "./MainNav";
import Uploader from "../data/Uploader";
import { useUser } from "../features/authentication/useUser";

const StyledSidebar = styled.aside`
  background-color: var(--color-grey-0);
  padding: 4rem 2.4rem;
  border-right: 1px solid var(--color-grey-100);

  grid-row: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 3.8rem;
`;

function Sidebar() {
  const { isAdmin } = useUser();
  // Outil de démonstration destructeur : jamais embarqué en production.
  const showDemoUploader = import.meta.env.DEV && isAdmin;

  return (
    <StyledSidebar>
      <Logo />
      <MainNav />

      {showDemoUploader && <Uploader />}
    </StyledSidebar>
  );
}

export default Sidebar;
