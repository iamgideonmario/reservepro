import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { XCircle } from "lucide-react";

export default function PaymentCancel() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-md px-4 py-20 text-center" data-testid="payment-cancel-page">
        <XCircle className="mx-auto h-12 w-12 text-zinc-400" />
        <h1 className="mt-4 font-playfair text-2xl font-semibold text-zinc-900">Payment cancelled</h1>
        <p className="mt-2 text-sm text-zinc-500">No charge was made. You can try again anytime from your dashboard.</p>
        <Link to="/dashboard">
          <Button variant="outline" className="mt-6" data-testid="back-to-dashboard-btn">Back to dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
