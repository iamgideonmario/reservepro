import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { api, formatErr } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, KeyRound, XCircle } from "lucide-react";

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { setAuthFromGoogle } = useAuth();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get(`/auth/reset-password/${token}`).then((r) => setPreview(r.data)).catch((e) => setError(formatErr(e.response?.data?.detail) || "Invalid link")).finally(() => setLoading(false));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) {
      toast.error("Passwords don't match");
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post("/auth/reset-password", { token, password: form.password });
      setAuthFromGoogle(data.user, data.token);
      toast.success("Password reset. You're logged in.");
      const u = data.user;
      if (u.role === "owner") navigate(u.has_business ? "/dashboard" : "/onboarding");
      else navigate("/");
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Reset failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-3xl border border-zinc-200/70 bg-white p-6 shadow-sm sm:p-8">
          {loading ? (
            <div className="grid place-items-center py-10"><Loader2 className="h-6 w-6 animate-spin text-emerald-600" /></div>
          ) : error ? (
            <div className="text-center">
              <XCircle className="mx-auto h-10 w-10 text-zinc-400" />
              <p className="mt-3 text-zinc-700">{error}</p>
              <Button onClick={() => navigate("/forgot-password")} className="mt-4 bg-emerald-600 hover:bg-emerald-700">Request a new link</Button>
            </div>
          ) : (
            <>
              <KeyRound className="h-8 w-8 text-emerald-600" />
              <h1 className="mt-3 font-playfair text-2xl font-semibold sm:text-3xl">Reset your password</h1>
              <p className="mt-1 text-sm text-zinc-600">For <b>{preview.email}</b></p>
              <form onSubmit={submit} className="mt-6 space-y-4">
                <div>
                  <Label>New password</Label>
                  <Input type="password" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-1" data-testid="reset-password" />
                </div>
                <div>
                  <Label>Confirm new password</Label>
                  <Input type="password" minLength={6} required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} className="mt-1" data-testid="reset-confirm" />
                </div>
                <Button type="submit" disabled={submitting} className="h-11 w-full bg-emerald-600 hover:bg-emerald-700" data-testid="reset-submit">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Set new password"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
