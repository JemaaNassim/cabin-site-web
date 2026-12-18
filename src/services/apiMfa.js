import supabase from "./supabase";

export async function getAssuranceLevel() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new Error(error.message);
  return data;
}

export async function listTotpFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  const factors = data?.all ?? data?.totp ?? [];
  return factors.filter(
    (factor) => factor.factor_type === "totp" && factor.status === "verified"
  );
}

export async function enrollTotp(friendlyName = "Cabin Admin") {
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function challengeAndVerifyTotp({ factorId, code }) {
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (challengeError) throw new Error(challengeError.message);

  const { data, error } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code: String(code || "").trim(),
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function unenrollTotp(factorId) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw new Error(error.message);
}

export async function challengeExistingTotp() {
  const factors = await listTotpFactors();
  if (!factors.length) throw new Error("Aucun facteur TOTP configuré.");
  const { data, error } = await supabase.auth.mfa.challenge({
    factorId: factors[0].id,
  });
  if (error) throw new Error(error.message);
  return { factorId: factors[0].id, challengeId: data.id };
}
