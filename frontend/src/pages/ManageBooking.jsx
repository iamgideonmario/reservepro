import { useEffect, useState } from "react";
import { Link, useParams, useLocation, useNavigate } from "react-router-dom";
import { api, API, formatErr, formatPrice } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { CheckCircle2, Loader2, XCircle, CalendarClock, MailCheck, Sparkles, Star, CalendarPlus } from "lucide-react";

export default function ManageBooking() {
  const { token } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [date, setDate] = useState();
  const [slots, setSlots] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const justBooked = location.state?.justBooked;

  useEffect(() => {
    api.get(`/bookings/manage/${token}`).then((r) => setBooking(r.data)).catch(() => setBooking(null)).finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!date || !booking) return;
    const ds = formatDate(date);
    setSlotsLoading(true);
    api
      .get(`/marketplace/businesses/${booking.business_slug}/available-slots`, {
        params: { date: ds, service_id: booking.service_id },
      })
      .then((r) => setSlots(r.data.slots || []))
      .finally(() => setSlotsLoading(false));
  }, [date, booking]);

  const cancel = async () => {
    if (!confirm("Cancel this booking?")) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/bookings/manage/${token}/cancel`);
      setBooking(data);
      toast.success("Booking cancelled");
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const reschedule = async () => {
    if (!date || !chosen) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/bookings/manage/${token}/reschedule`, {
        date: formatDate(date),
        start_time: chosen,
      });
      setBooking(data);
      setRescheduleOpen(false);
      toast.success("Booking rescheduled");
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-emerald-600" /></div>;
  if (!booking) {
    return (
      <div className="min-h-screen bg-zinc-50">
        <Navbar />
        <div className="mx-auto max-w-md px-4 py-20 text-center">
          <XCircle className="mx-auto h-10 w-10 text-zinc-400" />
          <p className="mt-3 text-zinc-600">Booking not found.</p>
          <Link to="/"><Button className="mt-4 bg-emerald-600 hover:bg-emerald-700">Back to marketplace</Button></Link>
        </div>
      </div>
    );
  }

  const isCancelled = booking.status === "cancelled";

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        {justBooked && !isCancelled && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h2 className="mt-2 font-playfair text-2xl font-semibold text-emerald-900">Booking confirmed!</h2>
            <p className="mt-1 inline-flex items-center gap-1 text-sm text-emerald-700">
              <MailCheck className="h-4 w-4" /> A confirmation email with a calendar invite is on its way.
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-zinc-200/70 bg-white p-7 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-playfair text-2xl font-semibold text-zinc-900" data-testid="manage-business-name">{booking.business_name}</h1>
              <p className="mt-1 text-sm text-zinc-500">{booking.service_name}</p>
            </div>
            <Badge className={isCancelled ? "bg-zinc-100 text-zinc-600 hover:bg-zinc-100" : "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"}>
              {booking.status}
            </Badge>
          </div>

          <div className="mt-6 space-y-3 rounded-xl bg-zinc-50 p-4 text-sm">
            <div className="flex justify-between"><span className="text-zinc-500">Date</span><span className="font-medium">{booking.date}</span></div>
            <div className="flex justify-between"><span className="text-zinc-500">Time</span><span className="font-medium">{booking.start_time} – {booking.end_time}</span></div>
            <div className="flex justify-between"><span className="text-zinc-500">Duration</span><span className="font-medium">{booking.duration_minutes} min</span></div>
            <div className="flex justify-between"><span className="text-zinc-500">Price</span><span className="font-medium">{formatPrice(booking.price_cents, booking.currency)}</span></div>
            <div className="flex justify-between"><span className="text-zinc-500">Guest</span><span className="font-medium">{booking.guest_name}</span></div>
          </div>

          {!isCancelled && (
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={`${API}/bookings/manage/${token}/calendar.ics`} download>
                <Button variant="outline" className="border-emerald-300 text-emerald-700 hover:bg-emerald-50" data-testid="add-to-calendar-btn">
                  <CalendarPlus className="mr-1 h-4 w-4" /> Add to calendar
                </Button>
              </a>
              <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="border-zinc-300" data-testid="reschedule-btn"><CalendarClock className="mr-1 h-4 w-4" /> Reschedule</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader><DialogTitle className="font-playfair">Choose a new time</DialogTitle></DialogHeader>
                  <CalendarUI mode="single" selected={date} onSelect={(d) => { setDate(d); setChosen(null); }} disabled={(d) => d < new Date(new Date().toDateString())} />
                  {date && (
                    <>
                      <p className="text-xs uppercase tracking-wide text-zinc-500">Available times</p>
                      {slotsLoading ? <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> : slots.length === 0 ? (
                        <p className="text-sm text-zinc-500">No slots available.</p>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {slots.map((s) => (
                            <button
                              key={s}
                              onClick={() => setChosen(s)}
                              data-testid={`resched-slot-${s}`}
                              className={`rounded-lg border px-2 py-2 text-sm font-medium transition ${
                                chosen === s ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-200 hover:border-zinc-300"
                              }`}
                            >{s}</button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setRescheduleOpen(false)}>Cancel</Button>
                    <Button disabled={!chosen || busy} onClick={reschedule} className="bg-emerald-600 hover:bg-emerald-700" data-testid="confirm-reschedule">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm new time"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Button variant="outline" onClick={cancel} disabled={busy} className="border-red-200 text-red-600 hover:bg-red-50" data-testid="cancel-booking">
                Cancel booking
              </Button>
            </div>
          )}
        </div>

        {!isCancelled && (
          <ReviewCard booking={booking} token={token} onReviewed={(rev) => setBooking({ ...booking, review: rev })} />
        )}

        {!user && (
          <div className="mt-6 flex items-center justify-between rounded-2xl border border-zinc-200/70 bg-white p-5">
            <div>
              <p className="font-medium text-zinc-900 inline-flex items-center gap-1"><Sparkles className="h-4 w-4 text-emerald-600" /> Save your bookings</p>
              <p className="text-sm text-zinc-500">Create an account to view all your reservations in one place.</p>
            </div>
            <Button onClick={() => navigate("/register")} className="bg-emerald-600 hover:bg-emerald-700" data-testid="post-book-signup">Create account</Button>
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewCard({ booking, token, onReviewed }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const review = booking.review;

  const submit = async () => {
    if (!rating) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/bookings/manage/${token}/review`, { rating, comment });
      onReviewed(data);
      toast.success("Thanks for your review!");
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-zinc-200/70 bg-white p-6" data-testid="review-card">
      {review ? (
        <>
          <p className="font-medium text-zinc-900">Your review</p>
          <div className="mt-2 flex items-center gap-0.5" data-testid="submitted-review-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} className={`h-5 w-5 ${n <= review.rating ? "fill-amber-400 text-amber-400" : "text-zinc-200"}`} />
            ))}
          </div>
          {review.comment && <p className="mt-2 text-sm text-zinc-700">{review.comment}</p>}
          <p className="mt-2 text-xs text-zinc-400">Thanks for sharing your experience — it helps others book with confidence.</p>
        </>
      ) : (
        <>
          <p className="font-medium text-zinc-900">How was your experience?</p>
          <p className="text-sm text-zinc-500">Rate {booking.business_name} to help others choose.</p>
          <div className="mt-3 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                data-testid={`star-${n}`}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star className={`h-7 w-7 ${(hover || rating) >= n ? "fill-amber-400 text-amber-400" : "text-zinc-300"}`} />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us more (optional)…"
                data-testid="review-comment"
                className="mt-3 w-full rounded-lg border border-zinc-200 p-3 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <Button onClick={submit} disabled={busy} className="mt-2 bg-emerald-600 hover:bg-emerald-700" data-testid="submit-review">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit review"}
              </Button>
            </>
          )}
        </>
      )}
    </div>
  );
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
