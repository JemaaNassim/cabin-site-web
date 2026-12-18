import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import styled from "styled-components";
import { listStaff, setAdminRole } from "../../services/apiStaff";
import { useUser } from "./useUser";
import Spinner from "../../ui/Spinner";
import Button from "../../ui/Button";

const Wrapper = styled.div`
  max-width: 96rem;
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  background: var(--color-grey-0);
  border: 1px solid var(--color-grey-100);
  border-radius: var(--border-radius-md);
  overflow: hidden;
  font-size: 1.3rem;

  th, td {
    text-align: left;
    padding: 1.2rem 1.6rem;
    border-bottom: 1px solid var(--color-grey-100);
  }

  th {
    font-weight: 600;
    color: var(--color-grey-600);
    background: var(--color-grey-50);
  }

  tr:last-child td {
    border-bottom: none;
  }
`;

const Badge = styled.span`
  display: inline-block;
  padding: 0.3rem 0.9rem;
  border-radius: 999px;
  font-size: 1.2rem;
  font-weight: 600;
  background: ${({ $admin }) =>
    $admin ? "var(--color-brand-100)" : "var(--color-grey-100)"};
  color: ${({ $admin }) =>
    $admin ? "var(--color-brand-700)" : "var(--color-grey-600)"};
`;

const Notice = styled.p`
  font-size: 1.3rem;
  color: var(--color-grey-500);
`;

function StaffList() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useUser();

  const { data: users = [], isLoading, error, refetch } = useQuery({
    queryKey: ["staff"],
    queryFn: listStaff,
  });

  async function handleToggle(target) {
    const makeAdmin = target.role !== "admin";
    const label = makeAdmin
      ? `Promouvoir ${target.email} administrateur ?`
      : `Retirer le rôle administrateur de ${target.email} ?`;
    if (!window.confirm(label)) return;

    try {
      await setAdminRole(target.id, makeAdmin);
      await refetch();
      toast.success("Rôle mis à jour. L’utilisateur doit se reconnecter.");
      if (target.id === currentUser?.id) {
        await queryClient.invalidateQueries({ queryKey: ["user"] });
      }
    } catch (err) {
      toast.error(err.message || "Mise à jour impossible.");
    }
  }

  if (isLoading) return <Spinner />;

  if (error) {
    return (
      <Wrapper>
        <Notice>{error.message}</Notice>
      </Wrapper>
    );
  }

  return (
    <Wrapper>
      <Notice>
        Les comptes sont créés depuis le tableau de bord Supabase
        (Authentication → Users). Seuls les comptes portant le rôle
        administrateur accèdent au back-office et aux données (RLS).
      </Notice>
      <Table>
        <thead>
          <tr>
            <th>E-mail</th>
            <th>Nom</th>
            <th>Rôle</th>
            <th>Créé le</th>
            <th>Dernière connexion</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.email}</td>
              <td>{u.full_name || "—"}</td>
              <td>
                <Badge $admin={u.role === "admin"}>{u.role}</Badge>
              </td>
              <td>
                {u.created_at
                  ? new Date(u.created_at).toLocaleDateString("fr-FR")
                  : "—"}
              </td>
              <td>
                {u.last_sign_in_at
                  ? new Date(u.last_sign_in_at).toLocaleString("fr-FR")
                  : "Jamais"}
              </td>
              <td>
                <Button
                  type="button"
                  size="small"
                  variation={u.role === "admin" ? "secondary" : "primary"}
                  disabled={u.id === currentUser?.id && u.role === "admin"}
                  onClick={() => handleToggle(u)}
                >
                  {u.role === "admin" ? "Retirer admin" : "Promouvoir admin"}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Wrapper>
  );
}

export default StaffList;
