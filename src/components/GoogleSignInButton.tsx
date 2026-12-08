import { useState } from "react";
import { signInWithPopup, signInWithRedirect } from "firebase/auth";
import { Loader2, UserCircle2 } from "lucide-react";
import { auth, googleProvider } from "../firebase";

interface GoogleSignInButtonProps {
  label?: string;
  onSuccess?: () => void;
  onError?: (message: string | null) => void;
  className?: string;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: string }).code)
      : "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "";
    case "auth/unauthorized-domain":
      return "Agrega este dominio en Firebase Console → Authentication → Dominios autorizados.";
    case "auth/network-request-failed":
      return "Sin conexión a internet. Verifica tu red e intenta nuevamente.";
    default:
      return err instanceof Error
        ? err.message
        : "No se pudo iniciar sesión con Google.";
  }
}

export function GoogleSignInButton({
  label = "Continuar con Google",
  onSuccess,
  onError,
  className = "",
}: GoogleSignInButtonProps) {
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    onError?.(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess?.();
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      if (code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      const mapped = mapFirebaseAuthError(err);
      if (mapped) {
        onError?.(mapped);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleClick}
      className={`viru-gradient-btn w-full h-[50px] rounded-[14px] px-4 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-md transition active:scale-[0.985] disabled:opacity-60 ${className}`}
    >
      {loading ? (
        <>
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Conectando...</span>
        </>
      ) : (
        <>
          <UserCircle2 className="w-5 h-5" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
