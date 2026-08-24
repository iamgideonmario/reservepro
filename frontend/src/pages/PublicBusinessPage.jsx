import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, fileUrl, formatErr, formatPrice, displayPrice } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { MapPin, Clock, ArrowLeft, Loader2, Star } from "lucide-react";

export default function PublicBusinessPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [biz, setBiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bizBanners, setBizBanners] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [chosenStaffId, setChosenStaffId] = useState(null);
  const [date, setDate] = useState(undefined);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [chosenSlot, setChosenSlot] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [guest, setGuest] = useState({ guest_name: "", guest_email: "", guest_phone: "", notes: "" });
  const [submitting, setSubmitting] = useState(false);
  const viewerTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  useEffect(() => {
    setLoading(true);
    api
      .get(`/marketplace/businesses/${slug}`)
      .then((r) => setBiz(r.data))
      .catch(() => navigate("/"))
      .finally(() => setLoading(false));
    api
      .get(`/site/banners`, { params: { placement: "business_page", for_business_slug: slug } })
      .then((r) => setBizBanners(r.data))
      .catch(() => setBizBanners([]));
  }, [slug, navigate]);

  useEffect(() => {
    if (user) setGuest((g) => ({ ...g, guest_name: g.guest_name || user.name, guest_email: g.guest_email || user.email }));
  }, [user]);

  useEffect(() => {
    if (!selectedService || !date) {
      setSlots([]);
      return;
    }
    const ds = formatDate(date);
    setSlotsLoading(true);
    const params = { date: ds, service_id: selectedService.id };
    if (chosenStaffId) params.staff_id = chosenStaffId;
    api
      .get(`/marketplace/businesses/${slug}/available-slots`, { params })
      .then((r) => setSlots(r.data.slots || []))
      .catch(() => setSlots([]))
      .finally(() => setSlotsLoading(false));
  }, [selectedService, date, slug, chosenStaffId]);

  const submit = async (e) => {
    e.preventDefault();
    if (!selectedService || !date || !chosenSlot) return;
    setSubmitting(true);
    try {
      const { data } = await api.post("/bookings", {
        business_slug: slug,
        service_id: selectedService.id,
        date: formatDate(date),
        start_time: chosenSlot,
        viewer_timezone: viewerTz,
        ...guest,
      });
      navigate(`/booking/${data.manage_token}`, { state: { justBooked: true } });
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Booking failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-emerald-600" /></div>;
  }
  if (!biz) return null;

  const isPaid = biz.plan === "paid";

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      {/* Hero header */}
      <div className="relative h-56 w-full overflow-hidden sm:h-72">
        {biz.photo_url ? (
          <img src={fileUrl(biz.photo_url)} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-emerald-100 to-teal-100" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-900/60 to-transparent" />
        <button onClick={() => navigate("/")} className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-sm font-medium text-zinc-700 backdrop-blur hover:bg-white" data-testid="back-to-marketplace">
          <ArrowLeft className="h-4 w-4" /> Marketplace
        </button>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="-mt-16 rounded-2xl border border-zinc-200/70 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex-1">
              <h1 className="font-playfair text-3xl font-semibold text-zinc-900 sm:text-4xl" data-testid="biz-public-name">{biz.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
                <Badge variant="secondary">{biz.category}</Badge>
                {biz.is_featured && (
                  <Badge className="bg-gradient-to-r from-amber-500 to-amber-400 text-white hover:from-amber-500 hover:to-amber-400" data-testid="biz-featured-badge">
                    <Star className="mr-1 h-3 w-3 fill-current" /> Featured
                  </Badge>
                )}
                {biz.avg_rating != null && (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-600" data-testid="biz-avg-rating">
                    <Star className="h-3.5 w-3.5 fill-current" /> {biz.avg_rating} · {biz.review_count} review{biz.review_count === 1 ? "" : "s"}
                  </span>
                )}
                {biz.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{biz.location}</span>}
              </div>
              {biz.description && <p className="mt-3 max-w-2xl text-zinc-700">{biz.description}</p>}
            </div>
          </div>
        </div>

        <div className="my-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Services */}
          <section className="lg:col-span-2">
            <h2 className="font-playfair text-2xl font-semibold text-zinc-900">Services</h2>
            <div className="mt-4 space-y-3">
              {biz.services?.length === 0 && (
                <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500">
                  No services yet.
                </div>
              )}
              {biz.services?.map((s) => (
                <button
                  key={s.id}
                  onClick={() => { setSelectedService(s); setChosenSlot(null); setChosenStaffId(null); }}
                  data-testid={`select-service-${s.id}`}
                  className={`w-full rounded-2xl border bg-white p-5 text-left transition ${
                    selectedService?.id === s.id ? "border-emerald-500 ring-2 ring-emerald-100" : "border-zinc-200/70 hover:border-zinc-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-medium text-zinc-900">{s.name}</h3>
                      {s.description && <p className="mt-1 text-sm text-zinc-600">{s.description}</p>}
                      <div className="mt-2 flex items-center gap-3 text-sm text-zinc-500">
                        <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {s.duration_minutes} min</span>
                      </div>
                    </div>
                    <div className="font-playfair text-lg font-semibold text-emerald-700">{displayPrice(s)}</div>
                  </div>
                </button>
              ))}
            </div>
            {!isPaid && (
              <p className="mt-6 text-center text-xs text-zinc-400">Powered by ReservePro</p>
            )}

            {/* Reviews */}
            <div className="mt-10" data-testid="reviews-section">
              <h2 className="font-playfair text-2xl font-semibold text-zinc-900">
                Reviews {biz.review_count > 0 && <span className="text-base font-normal text-zinc-500">({biz.review_count})</span>}
              </h2>
              {(!biz.reviews || biz.reviews.length === 0) ? (
                <p className="mt-3 rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500" data-testid="no-reviews">
                  No reviews yet. Book a service and be the first to review!
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {biz.reviews.map((r) => (
                    <div key={r.id} className="rounded-2xl border border-zinc-200/70 bg-white p-5" data-testid={`review-${r.id}`}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700">
                            {(r.author_name || "G").charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-zinc-900">{r.author_name}</p>
                            {r.service_name && <p className="text-xs text-zinc-500">{r.service_name}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star key={n} className={`h-4 w-4 ${n <= r.rating ? "fill-amber-400 text-amber-400" : "text-zinc-200"}`} />
                          ))}
                        </div>
                      </div>
                      {r.comment && <p className="mt-3 text-sm text-zinc-700">{r.comment}</p>}
                      {r.reply && (
                        <div className="mt-3 rounded-xl border-l-4 border-emerald-500 bg-emerald-50/60 p-3" data-testid={`review-reply-${r.id}`}>
                          <p className="text-xs font-semibold text-emerald-800">Response from {r.reply.author_name}</p>
                          <p className="mt-1 text-sm text-zinc-700">{r.reply.text}</p>
                        </div>
                      )}
                      <p className="mt-2 text-xs text-zinc-400">{new Date(r.created_at).toLocaleDateString()}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!isPaid && bizBanners.length > 0 && (
              <div className="mt-6 space-y-3">
                {bizBanners.map((b) => (
                  <a
                    key={b.id}
                    href={b.link_url || "#"}
                    target={b.link_url ? "_blank" : undefined}
                    rel="noreferrer"
                    className="block overflow-hidden rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 hover:shadow-sm"
                    data-testid={`biz-banner-${b.id}`}
                  >
                    {b.image_path && <img src={fileUrl(`/api/files/${b.image_path}`)} alt="" className="h-24 w-full object-cover" />}
                    <div className="flex items-center justify-between px-4 py-3">
                      <span className="text-sm font-medium text-zinc-800">{b.title}</span>
                      <span className="text-xs text-zinc-500">Sponsored</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>

          {/* Calendar + slots */}
          <aside className="rounded-2xl border border-zinc-200/70 bg-white p-6 lg:sticky lg:top-24 lg:self-start">
            <h2 className="font-playfair text-xl font-semibold">Pick a date</h2>
            {!selectedService ? (
              <p className="mt-3 text-sm text-zinc-500">Select a service first.</p>
            ) : (
              <>
                {(() => {
                  const eligibleStaff = (biz.staff || []).filter((m) => {
                    if (!selectedService.staff_ids?.length) return false; // service is open to anyone
                    return selectedService.staff_ids.includes(m.id);
                  });
                  if (eligibleStaff.length === 0) return null;
                  return (
                    <div className="mb-3">
                      <p className="text-xs uppercase tracking-wide text-zinc-500">Who'd you like to see?</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => { setChosenStaffId(null); setChosenSlot(null); }}
                          data-testid="staff-pick-any"
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                            !chosenStaffId ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >Any</button>
                        {eligibleStaff.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => { setChosenStaffId(m.id); setChosenSlot(null); }}
                            data-testid={`staff-pick-${m.id}`}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                              chosenStaffId === m.id ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
                            }`}
                          >{m.name}{m.position ? ` · ${m.position}` : ""}</button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <CalendarUI
                  mode="single"
                  selected={date}
                  onSelect={(d) => { setDate(d); setChosenSlot(null); }}
                  disabled={(d) => d < new Date(new Date().toDateString())}
                  className="mt-3"
                  data-testid="booking-calendar"
                />
                {date && (
                  <div className="mt-4">
                    <p className="text-xs uppercase tracking-wide text-zinc-500">Available times</p>
                    <p className="text-xs text-zinc-400">Times shown in {biz.timezone}</p>
                    {slotsLoading ? (
                      <Loader2 className="mt-3 h-4 w-4 animate-spin text-emerald-600" />
                    ) : slots.length === 0 ? (
                      <p className="mt-3 text-sm text-zinc-500">No slots available.</p>
                    ) : (
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {slots.map((s) => (
                          <button
                            key={s}
                            onClick={() => setChosenSlot(s)}
                            data-testid={`slot-${s}`}
                            className={`rounded-lg border px-2 py-2 text-sm font-medium transition ${
                              chosenSlot === s
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                            }`}
                          >{s}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {chosenSlot && (
                  <Button
                    className="mt-5 w-full bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => setDialogOpen(true)}
                    data-testid="proceed-to-book"
                  >
                    Book {selectedService.name} · {displayPrice(selectedService)}
                  </Button>
                )}
              </>
            )}
          </aside>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md" data-testid="booking-dialog">
          <DialogHeader>
            <DialogTitle className="font-playfair">Your details</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label>Full name *</Label>
              <Input required value={guest.guest_name} onChange={(e) => setGuest({ ...guest, guest_name: e.target.value })} data-testid="guest-name" className="mt-1" />
            </div>
            <div>
              <Label>Email *</Label>
              <Input type="email" required value={guest.guest_email} onChange={(e) => setGuest({ ...guest, guest_email: e.target.value })} data-testid="guest-email" className="mt-1" />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={guest.guest_phone} onChange={(e) => setGuest({ ...guest, guest_phone: e.target.value })} data-testid="guest-phone" className="mt-1" />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea rows={3} value={guest.notes} onChange={(e) => setGuest({ ...guest, notes: e.target.value })} data-testid="guest-notes" className="mt-1" placeholder="Anything we should know?" />
            </div>
            <div className="rounded-lg bg-zinc-50 p-3 text-sm">
              <p className="font-medium">{selectedService?.name} · {displayPrice(selectedService)}</p>
              <p className="text-zinc-600">{date ? formatDate(date) : ""} at {chosenSlot} ({biz.timezone})</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700" data-testid="confirm-booking">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
