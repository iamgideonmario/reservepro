import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatPrice } from "@/lib/api";
import Navbar from "@/components/Navbar";
import { Badge } from "@/components/ui/badge";
import { Loader2, Calendar } from "lucide-react";

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/me/customer-bookings").then((r) => setBookings(r.data)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-playfair text-3xl font-semibold text-zinc-900">My bookings</h1>
        <p className="mt-1 text-sm text-zinc-500">Manage reservations across all businesses.</p>

        {loading ? (
          <Loader2 className="mt-10 h-6 w-6 animate-spin text-emerald-600" />
        ) : bookings.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center">
            <Calendar className="mx-auto h-8 w-8 text-zinc-400" />
            <p className="mt-2 text-zinc-600">No bookings yet.</p>
            <Link to="/" className="mt-3 inline-block text-sm font-medium text-emerald-600 hover:underline">Browse marketplace</Link>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {bookings.map((b) => (
              <Link
                key={b.id}
                to={`/booking/${b.manage_token}`}
                className="block rounded-2xl border border-zinc-200/70 bg-white p-5 transition hover:border-emerald-200 hover:shadow-sm"
                data-testid={`my-booking-${b.id}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-zinc-900">{b.business_name}</p>
                    <p className="text-sm text-zinc-500">{b.service_name}</p>
                  </div>
                  <Badge className={b.status === "confirmed" ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-100"}>{b.status}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-zinc-500">
                  <span><strong className="text-zinc-700">{b.date}</strong> · {b.start_time}–{b.end_time}</span>
                  <span>{formatPrice(b.price_cents, b.currency)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
