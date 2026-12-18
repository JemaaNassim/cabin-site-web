import { useState } from "react";
import Button from "../../ui/Button";
import Form from "../../ui/Form";
import Input from "../../ui/Input";
import FormRowVertical from "../../ui/FormRowVertical";
import { useLogin } from "./useLogin";
import SpinnerMini from "../../ui/SpinnerMini";
import Logo from "../../ui/Logo";
import Heading from "../../ui/Heading";
import toast from "react-hot-toast";
import { requestPasswordReset } from "../../services/apiAuth";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);
  const { login, isLoading } = useLogin();

  function handleSubmit(e) {
    e.preventDefault();
    if (!email || !password) return;
    login(
      { email, password },
      {
        onSettled: () => {
          setEmail("");
          setPassword("");
        },
      }
    );
  }

  async function handleForgotPassword() {
    if (!email) {
      toast.error("Saisissez d’abord votre adresse e-mail.");
      return;
    }
    setIsSendingReset(true);
    try {
      await requestPasswordReset(email);
      toast.success("Lien de réinitialisation envoyé par e-mail.");
    } catch (error) {
      toast.error(error.message || "Envoi impossible.");
    } finally {
      setIsSendingReset(false);
    }
  }

  return (
    <Form onSubmit={handleSubmit}>
      <Logo />
      <Heading as="h4">ADMIN LOGIN</Heading>
      <FormRowVertical label="Email address">
        <Input
          type="email"
          id="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLoading}
        />
      </FormRowVertical>

      <FormRowVertical label="Password">
        <Input
          type="password"
          id="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLoading}
        />
      </FormRowVertical>
      <FormRowVertical>
        <Button size="large" disabled={isLoading}>
          {!isLoading ? "Log in" : <SpinnerMini />}
        </Button>
      </FormRowVertical>
      <Button
        type="button"
        size="small"
        variation="secondary"
        onClick={handleForgotPassword}
        disabled={isSendingReset || isLoading}
      >
        {isSendingReset ? "Envoi…" : "Mot de passe oublié ?"}
      </Button>
      <p style={{ fontSize: "1.2rem", color: "var(--color-grey-500)", textAlign: "center" }}>
        Accès réservé aux comptes administrateurs.
      </p>
    </Form>
  );
}

export default LoginForm;
