import StaffList from "../features/authentication/StaffList";
import Heading from "../ui/Heading";

function Users() {
  return (
    <>
      <Heading as="h1">Utilisateurs et rôles</Heading>
      <StaffList />
    </>
  );
}

export default Users;
