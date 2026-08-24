import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const { refreshUser } = useAuth();
  const [state, setState] = useState("checking"); // checking | paid | expired | error
  const [itemType, setItemType] = useState(null);
  const attempts = useRef(0);

  useEffect(() => {
    if (!sessionId) { setState("error"); return; }
    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      if (attempts.current >= 8) { setState("error"); return; }
      attempts.current += 1;
      try {
        const { data } = await api.get(`/payments/status/${sessionId}`);
        if (data.payment_status === "paid") {
          setItemType(data.item_type);
          setState("paid");
          refreshUser?.();
          return;
        }
        if (data.status === "expired") { setState("expired"); return; }
        setTimeout(poll, 2000);
      } catch {
        setState("error");
      }
    };
    poll();
    return () => { cancelled = true; };
  }, [sessionId]);

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-md px-4 py-20 text-center" data-testid="payment-success-page">
        {state === "checking" && (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-emerald-600" />
            <h1 className="mt-4 font-playfair text-2xl font-semibold text-zinc-900">Confirming your payment…</h1>
            <p className="mt-2 text-sm text-zinc-500">This usually takes a few seconds. Please don't close this page.</p>
          </>
        )}
        {state === "paid" && (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="mt-4 font-playfair text-2xl font-semibold text-zinc-900" data-testid="payment-confirmed">
              {itemType === "featured" ? "You're featured!" : "Payment successful!"}
            </h1>
            <p className="mt-2 text-sm text-zinc-600">
              {itemType === "featured"
                ? "Your business now has a gold spotlight and is pinned to the top of the marketplace."
                : "Your plan has been upgraded. All paid features are now unlocked."}
            </p>
            <Link to="/dashboard">
              <Button className="mt-6 bg-emerald-600 hover:bg-emerald-700" data-testid="back-to-dashboard-btn">Go to dashboard</Button>
            </Link>
          </>
        )}
        {(state === "expired" || state === "error") && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-red-500" />
            <h1 className="mt-4 font-playfair text-2xl font-semibold text-zinc-900">
              {state === "expired" ? "Payment session expired" : "We couldn't confirm the payment"}
            </h1>
            <p className="mt-2 text-sm text-zinc-500">
              {state === "expired" ? "Please try again from your dashboard." : "If you were charged, contact support — otherwise try again."}
            </p>
            <Link to="/dashboard">
              <Button variant="outline" className="mt-6" data-testid="back-to-dashboard-btn">Back to dashboard</Button>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
