import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { api, formatErr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, MailCheck, ArrowLeft } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setSent(true);
      toast.success("Check your email (mocked)");
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto flex max-w-md flex-col px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-3xl border border-zinc-200/70 bg-white p-6 shadow-sm sm:p-8">
          {!sent ? (
            <>
              <h1 className="font-playfair text-2xl font-semibold text-zinc-900 sm:text-3xl">Forgot password?</h1>
              <p className="mt-1 text-sm text-zinc-600">We'll email a reset link.</p>
              <form onSubmit={submit} className="mt-6 space-y-4">
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-email" className="mt-1" />
                </div>
                <Button type="submit" disabled={loading} className="h-11 w-full bg-emerald-600 hover:bg-emerald-700" data-testid="forgot-submit">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reset link"}
                </Button>
              </form>
            </>
          ) : (
            <div className="text-center">
              <MailCheck className="mx-auto h-12 w-12 text-emerald-600" />
              <h1 className="mt-3 font-playfair text-2xl font-semibold">Check your email</h1>
              <p className="mt-2 text-sm text-zinc-600">If <b>{email}</b> matches an account, a reset link has been sent.</p>
              <p className="mt-2 text-xs text-zinc-500">Emails are mocked in this preview — see <code className="text-emerald-700">/api/mock-emails</code>.</p>
            </div>
          )}
          <Link to="/login" className="mt-6 inline-flex items-center gap-1 text-sm text-emerald-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to log in
          </Link>
        </div>
      </div>
    </div>
  );
}
