import supabase from "./supabase";

export async function listStaff() {
  const { data, error } = await supabase.rpc("admin_list_users");
  if (error) {
    if (error.code === "PGRST202" || /Could not find the function/i.test(error.message)) {
      throw new Error(
        "Fonction admin_list_users absente : exécutez supabase-migrations/02_security_rls_roles.sql."
      );
    }
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function setAdminRole(userId, makeAdmin) {
  const { error } = await supabase.rpc("admin_set_admin_role", {
    target_user_id: userId,
    make_admin: Boolean(makeAdmin),
  });
  if (error) throw new Error(error.message);
}
