import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { api, fileUrl, formatErr } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, CheckCircle2, XCircle, MailOpen } from "lucide-react";

const ROLE_LABEL = { owner: "Owner", manager: "Manager", staff: "Staff", viewer: "Read-only" };

export default function AcceptInvite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    api
      .get(`/staff/invite/${token}`)
      .then((r) => setInvite(r.data))
      .catch((e) => setError(formatErr(e.response?.data?.detail) || "Invite not found"))
      .finally(() => setLoading(false));
  }, [token]);

  const accept = async () => {
    setAccepting(true);
    try {
      const { data } = await api.post(`/staff/invite/${token}/accept`);
      await refreshUser();
      toast.success(`Welcome to ${data.business_name}!`);
      navigate("/dashboard");
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail));
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
        {loading ? (
          <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-emerald-600" /></div>
        ) : error ? (
          <div className="rounded-3xl border border-zinc-200 bg-white p-8 text-center">
            <XCircle className="mx-auto h-10 w-10 text-zinc-400" />
            <p className="mt-3 text-zinc-700">{error}</p>
            <Button onClick={() => navigate("/")} className="mt-4 bg-emerald-600 hover:bg-emerald-700">Back home</Button>
          </div>
        ) : (
          <div className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
            <div className="flex items-center gap-3">
              {invite.photo_url ? (
                <img src={fileUrl(invite.photo_url)} alt="" className="h-14 w-14 rounded-2xl object-cover" />
              ) : (
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 font-playfair text-xl">
                  {invite.business_name?.[0] || "?"}
                </div>
              )}
              <div>
                <p className="text-xs uppercase tracking-wide text-zinc-500">You're invited to</p>
                <h1 className="font-playfair text-2xl font-semibold text-zinc-900">{invite.business_name}</h1>
              </div>
            </div>
            <div className="mt-6 space-y-2 text-sm">
              <p>Hi <b>{invite.staff_name}</b>, you've been invited as <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 ml-1">{ROLE_LABEL[invite.role] || invite.role}</Badge>.</p>
              {invite.position && <p className="text-zinc-600">Position: {invite.position}</p>}
              <p className="text-zinc-500"><MailOpen className="inline h-3.5 w-3.5 mr-1" /> Sent to {invite.staff_email}</p>
            </div>

            {!user ? (
              <div className="mt-6 space-y-3">
                <p className="text-sm text-zinc-600">Log in or create an account with <b>{invite.staff_email}</b> to accept.</p>
                <div className="flex gap-2">
                  <Button onClick={() => navigate("/login", { state: { from: `/invite/${token}` } })} className="flex-1 bg-emerald-600 hover:bg-emerald-700" data-testid="invite-go-login">Log in</Button>
                  <Button onClick={() => navigate(`/register?email=${encodeURIComponent(invite.staff_email)}`, { state: { from: `/invite/${token}` } })} variant="outline" className="flex-1 border-zinc-300" data-testid="invite-go-register">Sign up</Button>
                </div>
              </div>
            ) : user.email?.toLowerCase() !== (invite.staff_email || "").toLowerCase() ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                You're logged in as <b>{user.email}</b>. This invite is for <b>{invite.staff_email}</b>. Please log out and sign in with that email.
              </div>
            ) : (
              <Button onClick={accept} disabled={accepting} className="mt-6 w-full bg-emerald-600 hover:bg-emerald-700" data-testid="invite-accept">
                {accepting ? <Loader2 className="h-4 w-4 animate-spin" /> : <><CheckCircle2 className="mr-1 h-4 w-4" /> Accept invitation</>}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
