import { Component } from "react";
import PropTypes from "prop-types";

/**
 * Filet de sécurité global : si un composant lève une erreur au rendu,
 * on affiche un message lisible au lieu d'une page entièrement blanche.
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Erreur non gérée :", error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    const { children } = this.props;

    if (!error) return children;

    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1.6rem",
          padding: "2.4rem",
          fontFamily: "sans-serif",
          textAlign: "center",
        }}
      >
        <h2 style={{ margin: 0 }}>Une erreur est survenue</h2>
        <p style={{ margin: 0, color: "#6b7280", maxWidth: 560 }}>
          {error.message || "Erreur inconnue"}
        </p>
        <div style={{ display: "flex", gap: "1rem" }}>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 18px",
              borderRadius: 8,
              border: "none",
              background: "#4f46e5",
              color: "white",
              cursor: "pointer",
            }}
          >
            Recharger la page
          </button>
          <button
            onClick={() => this.setState({ error: null })}
            style={{
              padding: "10px 18px",
              borderRadius: 8,
              border: "1px solid #d1d5db",
              background: "white",
              cursor: "pointer",
            }}
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }
}

ErrorBoundary.propTypes = {
  children: PropTypes.node.isRequired,
};

export default ErrorBoundary;
