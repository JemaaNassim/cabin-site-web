import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import Logo from "../ui/Logo";
import Heading from "../ui/Heading";
import Form from "../ui/Form";
import FormRowVertical from "../ui/FormRowVertical";
import Input from "../ui/Input";
import Button from "../ui/Button";
import SpinnerMini from "../ui/SpinnerMini";
import { challengeAndVerifyTotp, listTotpFactors } from "../services/apiMfa";

function Mfa() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [factor, setFactor] = useState(null);
  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const factors = await listTotpFactors();
        if (!active) return;
        if (!factors.length) {
          navigate("/dashboard", { replace: true });
          return;
        }
        setFactor(factors[0]);
      } catch (error) {
        toast.error(error.message || "Vérification MFA impossible.");
      } finally {
        if (active) setChecking(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!factor || code.trim().length !== 6) {
      toast.error("Saisissez le code à 6 chiffres.");
      return;
    }
    setIsLoading(true);
    try {
      await challengeAndVerifyTotp({ factorId: factor.id, code });
      await queryClient.refetchQueries({ queryKey: ["mfa-assurance"] });
      toast.success("Double authentification validée.");
      navigate("/dashboard", { replace: true });
    } catch (error) {
      toast.error(error.message || "Code incorrect.");
    } finally {
      setIsLoading(false);
    }
  }

  if (checking) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <SpinnerMini />
      </div>
    );
  }

  return (
    <Form onSubmit={handleSubmit}>
      <Logo />
      <Heading as="h4">VÉRIFICATION EN DEUX ÉTAPES</Heading>
      <p style={{ fontSize: "1.3rem", color: "var(--color-grey-500)", textAlign: "center" }}>
        Saisissez le code à 6 chiffres de votre application d’authentification.
      </p>
      <FormRowVertical label="Code TOTP">
        <Input
          type="text"
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          disabled={isLoading}
        />
      </FormRowVertical>
      <FormRowVertical>
        <Button size="large" disabled={isLoading || !factor}>
          {isLoading ? <SpinnerMini /> : "Valider"}
        </Button>
      </FormRowVertical>
    </Form>
  );
}

export default Mfa;
