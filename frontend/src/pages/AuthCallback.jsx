import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export default function AuthCallback() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setAuthFromGoogle } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const hash = window.location.hash || "";
    const m = hash.match(/session_id=([^&]+)/);
    if (!m) {
      navigate("/login");
      return;
    }
    const session_id = decodeURIComponent(m[1]);
    const role = params.get("role") || undefined;

    api
      .post("/auth/google/session", { session_id, role })
      .then(({ data }) => {
        setAuthFromGoogle(data.user, data.token);
        toast.success("Signed in with Google");
        if (data.user.role === "owner") {
          navigate(data.user.has_business ? "/dashboard" : "/onboarding");
        } else {
          navigate("/");
        }
      })
      .catch(() => {
        toast.error("Google sign-in failed");
        navigate("/login");
      });
  }, [navigate, params, setAuthFromGoogle]);

  return (
    <div className="grid min-h-screen place-items-center bg-zinc-50">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
        <p className="mt-3 text-sm text-zinc-600">Signing you in…</p>
      </div>
    </div>
  );
}
