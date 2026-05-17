import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { api, formatErr } from "@/lib/api";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Store, User2 } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = params.get("role") === "owner" ? "owner" : "customer";
  const [role, setRole] = useState(initialRole);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await register({ ...form, role });
      toast.success("Account created!");
      if (u.role === "owner") navigate("/onboarding");
      else navigate("/");
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirect = window.location.origin + `/auth/callback?role=${role}`;
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto flex max-w-md flex-col px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-zinc-200/70 bg-white p-8 shadow-sm">
          <h1 className="font-playfair text-3xl font-semibold text-zinc-900">Create your account</h1>
          <p className="mt-1 text-sm text-zinc-600">Free to start. Upgrade any time.</p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRole("customer")}
              data-testid="role-customer"
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                role === "customer"
                  ? "border-emerald-600 bg-emerald-50/70"
                  : "border-zinc-200 hover:border-zinc-300"
              }`}
            >
              <User2 className={`mb-2 h-5 w-5 ${role === "customer" ? "text-emerald-600" : "text-zinc-500"}`} />
              <span className="font-medium text-sm">I'm a customer</span>
              <span className="text-xs text-zinc-500 mt-0.5">Book services</span>
            </button>
            <button
              type="button"
              onClick={() => setRole("owner")}
              data-testid="role-owner"
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                role === "owner"
                  ? "border-emerald-600 bg-emerald-50/70"
                  : "border-zinc-200 hover:border-zinc-300"
              }`}
            >
              <Store className={`mb-2 h-5 w-5 ${role === "owner" ? "text-emerald-600" : "text-zinc-500"}`} />
              <span className="font-medium text-sm">I run a business</span>
              <span className="text-xs text-zinc-500 mt-0.5">Take bookings</span>
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            className="mt-6 h-11 w-full justify-center gap-2 border-zinc-300"
            onClick={handleGoogle}
            data-testid="google-register-btn"
          >
            <GoogleIcon /> Continue with Google
          </Button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-zinc-200" /></div>
            <div className="relative flex justify-center text-xs"><span className="bg-white px-3 text-zinc-500">or with email</span></div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="name">{role === "owner" ? "Your name" : "Full name"}</Label>
              <Input
                id="name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                data-testid="register-name"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                data-testid="register-email"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                data-testid="register-password"
                className="mt-1"
              />
              <p className="mt-1 text-xs text-zinc-500">Min 6 characters.</p>
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full bg-emerald-600 hover:bg-emerald-700"
              data-testid="register-submit"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-600">
            Already have one?{" "}
            <Link to="/login" className="font-medium text-emerald-600 hover:underline" data-testid="register-to-login">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.4-1.6 4.1-5.5 4.1-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.6 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z"/>
    </svg>
  );
}
