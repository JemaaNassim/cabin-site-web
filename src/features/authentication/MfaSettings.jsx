import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import styled from "styled-components";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import FormRowVertical from "../../ui/FormRowVertical";
import SpinnerMini from "../../ui/SpinnerMini";
import {
  challengeAndVerifyTotp,
  enrollTotp,
  listTotpFactors,
  unenrollTotp,
} from "../../services/apiMfa";

const Box = styled.div`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-100);
  border-radius: var(--border-radius-md);
  padding: 1.6rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  max-width: 64rem;
`;

const Status = styled.p`
  font-size: 1.3rem;
  color: ${({ $enabled }) =>
    $enabled ? "var(--color-green-700)" : "var(--color-grey-500)"};
`;

const Qr = styled.img`
  width: 160px;
  height: 160px;
  background: white;
  padding: 8px;
  border-radius: 8px;
`;

const Secret = styled.code`
  font-family: "Sono";
  font-size: 1.3rem;
  letter-spacing: 0.08em;
  word-break: break-all;
`;

function MfaSettings() {
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const {
    data: factors = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["mfa-factors"],
    queryFn: listTotpFactors,
  });

  async function handleEnroll() {
    setBusy(true);
    try {
      const data = await enrollTotp("Cabin Admin");
      setEnrollment(data);
    } catch (error) {
      toast.error(error.message || "Activation impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    if (!enrollment || code.trim().length !== 6) {
      toast.error("Saisissez le code à 6 chiffres.");
      return;
    }
    setBusy(true);
    try {
      await challengeAndVerifyTotp({ factorId: enrollment.id, code });
      await queryClient.refetchQueries({ queryKey: ["mfa-assurance"] });
      await refetch();
      setEnrollment(null);
      setCode("");
      toast.success("Double authentification activée.");
    } catch (error) {
      toast.error(error.message || "Code incorrect.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable(factorId) {
    if (
      !window.confirm(
        "Désactiver la double authentification ? La protection MFA sera retirée de ce compte."
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await unenrollTotp(factorId);
      await queryClient.invalidateQueries({ queryKey: ["mfa-assurance"] });
      await refetch();
      toast.success("Double authentification désactivée.");
    } catch (error) {
      toast.error(error.message || "Désactivation impossible.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <SpinnerMini />;

  return (
    <Box>
      <Status $enabled={factors.length > 0}>
        {factors.length > 0
          ? "Double authentification (TOTP) active sur ce compte."
          : "Double authentification désactivée."}
      </Status>

      {factors.map((factor) => (
        <div key={factor.id} style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <span style={{ fontSize: "1.3rem", flex: 1 }}>
            {factor.friendly_name || "Application TOTP"} · ajouté le{" "}
            {new Date(factor.created_at).toLocaleDateString("fr-FR")}
          </span>
          <Button
            type="button"
            variation="danger"
            size="small"
            disabled={busy}
            onClick={() => handleDisable(factor.id)}
          >
            Désactiver
          </Button>
        </div>
      ))}

      {!enrollment && factors.length === 0 && (
        <div>
          <Button type="button" disabled={busy} onClick={handleEnroll}>
            {busy ? <SpinnerMini /> : "Activer la double authentification"}
          </Button>
        </div>
      )}

      {enrollment && (
        <div style={{ display: "flex", gap: "1.6rem", flexWrap: "wrap" }}>
          {enrollment.totp?.qr_code && (
            <Qr src={enrollment.totp.qr_code} alt="QR code TOTP" />
          )}
          <div style={{ flex: 1, minWidth: "24rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
            <p style={{ fontSize: "1.3rem" }}>
              Scannez le QR code avec votre application d’authentification, puis
              saisissez le code généré. Clé manuelle&nbsp;:{" "}
              <Secret>{enrollment.totp?.secret}</Secret>
            </p>
            <FormRowVertical label="Code à 6 chiffres">
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                disabled={busy}
              />
            </FormRowVertical>
            <div style={{ display: "flex", gap: "1rem" }}>
              <Button type="button" disabled={busy} onClick={handleVerify}>
                {busy ? <SpinnerMini /> : "Vérifier et activer"}
              </Button>
              <Button
                type="button"
                variation="secondary"
                size="small"
                disabled={busy}
                onClick={() => {
                  setEnrollment(null);
                  setCode("");
                }}
              >
                Annuler
              </Button>
            </div>
          </div>
        </div>
      )}
    </Box>
  );
}

export default MfaSettings;
