import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { api, fileUrl, formatErr, formatPrice, displayPrice, API_BASE } from "@/lib/api";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Loader2,
  Plus,
  Trash2,
  Camera,
  ExternalLink,
  Crown,
  Check,
  AlertTriangle,
  TrendingUp,
  Calendar,
  DollarSign,
  PieChart,
  Pencil,
  Sparkles,
  Star,
  Users,
  Lock,
  Mail,
  Copy,
  Eye,
} from "lucide-react";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const CATEGORIES = [
  "Beauty & Wellness",
  "Health & Medical",
  "Fitness & Sports",
  "Education & Tutoring",
  "Consulting & Coaching",
  "Home Services",
  "Professional Services",
  "Other",
];

export default function OwnerDashboard() {
  const { user, refreshUser } = useAuth();
  const [biz, setBiz] = useState(null);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [stats, setStats] = useState(null);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const myRole = biz?.my_role || (user?.role === "owner" ? "owner" : null);
  const canWrite = myRole === "owner" || myRole === "manager";

  const reload = async () => {
    const [b, s, bk, st, stf] = await Promise.all([
      api.get("/me/business"),
      api.get("/me/services"),
      api.get("/me/bookings"),
      api.get("/me/stats"),
      api.get("/me/staff"),
    ]);
    setBiz(b.data);
    setServices(s.data);
    setBookings(bk.data);
    setStats(st.data);
    setStaff(stf.data);
  };

  useEffect(() => {
    reload().finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!biz) {
    // If user has memberships, suggest accepting
    if (user?.memberships?.length > 0) {
      return (
        <div className="min-h-screen bg-zinc-50">
          <Navbar />
          <div className="mx-auto max-w-2xl px-4 py-12">
            <h1 className="font-playfair text-3xl font-semibold">Your team memberships</h1>
            <p className="mt-1 text-sm text-zinc-500">Choose a business to manage.</p>
            <div className="mt-6 space-y-3">
              {user.memberships.map((m) => (
                <div key={m.business_id} className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">{m.business_name}</p>
                      <p className="text-xs text-zinc-500">Role: {m.role}</p>
                    </div>
                    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">{m.role}</Badge>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-6 text-xs text-zinc-500">Tip: refresh this page to load your team's dashboard.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-zinc-50">
        <Navbar />
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="font-playfair text-3xl font-semibold">No business yet</h1>
          <p className="mt-2 text-zinc-600">Set up your business to start taking bookings.</p>
          <Link to="/onboarding">
            <Button className="mt-6 bg-emerald-600 hover:bg-emerald-700">Get started</Button>
          </Link>
        </div>
      </div>
    );
  }

  const isPaid = user?.plan === "paid";

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-playfair text-3xl font-semibold text-zinc-900 sm:text-4xl" data-testid="dashboard-biz-name">
              {biz.name}
            </h1>
            <div className="mt-1 flex items-center gap-2 text-sm text-zinc-500">
              <Badge variant="secondary">{biz.category}</Badge>
              {biz.location && <span>· {biz.location}</span>}
              <span>·</span>
              <Badge className={isPaid ? "bg-amber-100 text-amber-800 hover:bg-amber-100" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-100"}>
                {isPaid ? <><Crown className="mr-1 h-3 w-3" /> Paid</> : "Free plan"}
              </Badge>
              {myRole && myRole !== "owner" && (
                <Badge className="bg-indigo-100 text-indigo-700 hover:bg-indigo-100">
                  Your role: {myRole}
                </Badge>
              )}
            </div>
          </div>
          <Link to={`/b/${biz.slug}`} target="_blank">
            <Button variant="outline" className="gap-2 border-zinc-300" data-testid="view-public-page">
              View public page <ExternalLink className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard icon={Calendar} label="Bookings this month" value={stats?.this_month_bookings ?? 0} hint={`${stats?.confirmed_bookings ?? 0} confirmed`} />
          <StatCard icon={DollarSign} label="Revenue this month" value={formatPrice(stats?.this_month_revenue_cents || 0)} hint="Confirmed bookings" />
          <StatCard icon={TrendingUp} label="Active services" value={stats?.active_services ?? 0} hint={isPaid ? "Unlimited" : `${FREE_LIMIT}/${stats?.limit_services}`} limited={!isPaid && (stats?.active_services ?? 0) >= (stats?.limit_services ?? 10)} />
          <StatCard icon={PieChart} label="Total bookings" value={stats?.total_bookings ?? 0} hint={`${stats?.cancelled_bookings ?? 0} cancelled`} />
        </div>

        {!isPaid && (stats?.this_month_bookings ?? 0) >= (stats?.limit_bookings_per_month ?? 10) && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4" /> You've hit the Free plan booking limit for this month.
            </div>
            <Button size="sm" onClick={() => upgradeNow()} data-testid="upgrade-banner-btn" className="bg-amber-600 hover:bg-amber-700">
              Upgrade to Paid
            </Button>
          </div>
        )}

        {/* Tabs */}
        <Tabs defaultValue="services" className="mt-8">
          <TabsList className="bg-white border border-zinc-200" data-testid="dashboard-tabs">
            <TabsTrigger value="services" data-testid="tab-services">Services</TabsTrigger>
            <TabsTrigger value="availability" data-testid="tab-availability">Availability</TabsTrigger>
            <TabsTrigger value="bookings" data-testid="tab-bookings">Bookings</TabsTrigger>
            <TabsTrigger value="staff" data-testid="tab-staff">Staff</TabsTrigger>
            <TabsTrigger value="reviews" data-testid="tab-reviews">Reviews</TabsTrigger>
            <TabsTrigger value="profile" data-testid="tab-profile">Profile</TabsTrigger>
            <TabsTrigger value="plan" data-testid="tab-plan">Plan</TabsTrigger>
            <TabsTrigger value="payments" data-testid="tab-payments">Payments</TabsTrigger>
          </TabsList>

          <TabsContent value="services" className="mt-6">
            <ServicesPanel services={services} reload={reload} user={user} stats={stats} staff={staff} />
          </TabsContent>

          <TabsContent value="availability" className="mt-6">
            <AvailabilityPanel biz={biz} reload={reload} />
          </TabsContent>

          <TabsContent value="bookings" className="mt-6">
            <BookingsPanel bookings={bookings} reload={reload} />
          </TabsContent>

          <TabsContent value="staff" className="mt-6">
            <StaffPanel staff={staff} reload={reload} stats={stats} />
          </TabsContent>

          <TabsContent value="reviews" className="mt-6">
            <ReviewsPanel />
          </TabsContent>

          <TabsContent value="profile" className="mt-6">
            <ProfilePanel biz={biz} reload={reload} />
          </TabsContent>

          <TabsContent value="plan" className="mt-6">
            <PlanPanel user={user} refreshUser={refreshUser} reload={reload} stats={stats} />
          </TabsContent>

          <TabsContent value="payments" className="mt-6">
            <PaymentsPanel />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

const FREE_LIMIT = 10;

function StatCard({ icon: Icon, label, value, hint, limited }) {
  return (
    <div className={`rounded-2xl border bg-white p-5 ${limited ? "border-amber-200" : "border-zinc-200/70"}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</span>
        <Icon className={`h-4 w-4 ${limited ? "text-amber-600" : "text-emerald-600"}`} />
      </div>
      <div className="mt-2 font-playfair text-3xl font-semibold text-zinc-900">{value}</div>
      <div className="mt-1 text-xs text-zinc-500">{hint}</div>
    </div>
  );
}

async function upgradeNow(refreshUser, reload) {
  try {
    const { data } = await api.post("/payments/checkout", { item_type: "plan", package_slug: "paid", origin_url: window.location.origin });
    window.location.href = data.checkout_url;
  } catch (e) {
    toast.error("Could not start checkout");
  }
}

/* ------------- Services Panel ------------- */
function ServicesPanel({ services, reload, user, stats, staff = [] }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const isPaid = user?.plan === "paid";
  const atLimit = !isPaid && services.filter((s) => s.is_active).length >= (stats?.limit_services || 10);

  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200/70 p-5">
        <div>
          <h2 className="font-playfair text-xl font-semibold">Services</h2>
          <p className="text-sm text-zinc-500">What you offer, how long, how much.</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={atLimit} data-testid="add-service-btn">
              <Plus className="mr-1 h-4 w-4" /> Add service
            </Button>
          </DialogTrigger>
          <ServiceForm editing={editing} onClose={() => setOpen(false)} onSaved={reload} isPaid={isPaid} staff={staff} />
        </Dialog>
      </div>
      {atLimit && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
          Free plan supports up to {stats?.limit_services} active services. Upgrade for unlimited.
        </div>
      )}
      <div className="divide-y divide-zinc-200/70">
        {services.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">No services yet. Add your first.</div>
        ) : services.map((s) => (
          <div key={s.id} className="flex items-start justify-between gap-4 p-5" data-testid={`service-row-${s.id}`}>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h3 className="font-medium text-zinc-900">{s.name}</h3>
                {!s.is_active && <Badge variant="outline" className="text-xs">Inactive</Badge>}
                {s.category && <Badge variant="secondary" className="text-xs">{s.category}</Badge>}
              </div>
              {s.description && <p className="mt-1 text-sm text-zinc-600">{s.description}</p>}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-500">
                <span>{s.duration_minutes} min</span>
                <span>·</span>
                <span className="font-medium text-emerald-700">{displayPrice(s)}</span>
                {s.price_visible === false && <Badge variant="outline" className="text-[10px]">Price hidden</Badge>}
                {s.buffer_minutes > 0 && <><span>·</span><span>+{s.buffer_minutes}m buffer</span></>}
              </div>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" onClick={() => { setEditing(s); setOpen(true); }} data-testid={`edit-service-${s.id}`}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={async () => {
                  if (!confirm("Delete this service?")) return;
                  await api.delete(`/me/services/${s.id}`);
                  toast.success("Service deleted");
                  reload();
                }}
                data-testid={`delete-service-${s.id}`}
              >
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ServiceForm({ editing, onClose, onSaved, isPaid, staff = [] }) {
  const [form, setForm] = useState(
    editing
      ? { ...editing, staff_ids: editing.staff_ids || [] }
      : {
          name: "",
          description: "",
          duration_minutes: 30,
          price_cents: 0,
          currency: "USD",
          category: "",
          buffer_minutes: 0,
          is_active: true,
          price_visible: true,
          staff_ids: [],
        }
  );
  const [loading, setLoading] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        ...form,
        duration_minutes: Number(form.duration_minutes),
        price_cents: Number(form.price_cents),
        buffer_minutes: Number(form.buffer_minutes || 0),
      };
      if (editing) await api.put(`/me/services/${editing.id}`, payload);
      else await api.post("/me/services", payload);
      toast.success(editing ? "Service updated" : "Service added");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-lg" data-testid="service-form-dialog">
      <DialogHeader>
        <DialogTitle className="font-playfair">{editing ? "Edit service" : "New service"}</DialogTitle>
      </DialogHeader>
      <form onSubmit={save} className="space-y-4">
        <div>
          <Label>Name *</Label>
          <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="svc-name" className="mt-1" />
        </div>
        <div>
          <Label>Description</Label>
          <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="svc-description" className="mt-1" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Duration (min) *</Label>
            <Input type="number" min={5} required value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} data-testid="svc-duration" className="mt-1" />
          </div>
          <div>
            <Label>Price (cents) *</Label>
            <Input type="number" min={0} required value={form.price_cents} onChange={(e) => setForm({ ...form, price_cents: e.target.value })} data-testid="svc-price" className="mt-1" />
            <p className="mt-1 text-xs text-zinc-500">5000 = $50.00</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Currency</Label>
            <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label>Category</Label>
            <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Haircut" className="mt-1" />
          </div>
        </div>
        <div>
          <Label>Buffer time (min) {!isPaid && <span className="text-xs text-amber-600">— paid plan</span>}</Label>
          <Input
            type="number"
            min={0}
            value={form.buffer_minutes}
            onChange={(e) => setForm({ ...form, buffer_minutes: e.target.value })}
            disabled={!isPaid}
            data-testid="svc-buffer"
            className="mt-1"
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="active" checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
          <Label htmlFor="active">Active</Label>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
          <Switch
            id="price-visible"
            checked={form.price_visible !== false}
            onCheckedChange={(v) => setForm({ ...form, price_visible: v })}
            data-testid="svc-price-visible"
          />
          <div>
            <Label htmlFor="price-visible" className="cursor-pointer">Show price publicly</Label>
            <p className="text-xs text-zinc-500">Off → guests see “Price on request” instead of the amount.</p>
          </div>
        </div>
        {staff.filter((s) => s.is_active).length > 0 && (
          <div className="rounded-lg border border-zinc-200 p-3">
            <Label className="text-sm">Who can perform this service?</Label>
            <p className="text-xs text-zinc-500">Leave empty if anyone can do it. Otherwise pick specific staff.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {staff.filter((s) => s.is_active).map((m) => {
                const selected = (form.staff_ids || []).includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setForm({
                      ...form,
                      staff_ids: selected
                        ? form.staff_ids.filter((id) => id !== m.id)
                        : [...(form.staff_ids || []), m.id],
                    })}
                    data-testid={`svc-staff-${m.id}`}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {m.name}{m.position ? ` · ${m.position}` : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="svc-save">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : (editing ? "Save" : "Add service")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/* ------------- Availability ------------- */
function AvailabilityPanel({ biz, reload }) {
  const [slots, setSlots] = useState(biz.availability || []);
  const [loading, setLoading] = useState(false);

  const toggleDay = (day) => {
    const has = slots.some((s) => s.day_of_week === day);
    if (has) setSlots(slots.filter((s) => s.day_of_week !== day));
    else setSlots([...slots, { day_of_week: day, start_time: "09:00", end_time: "17:00" }].sort((a, b) => a.day_of_week - b.day_of_week));
  };

  const updateSlot = (day, key, val) => {
    setSlots(slots.map((s) => (s.day_of_week === day ? { ...s, [key]: val } : s)));
  };

  const save = async () => {
    setLoading(true);
    try {
      await api.put("/me/business", { availability: slots });
      toast.success("Availability updated");
      reload();
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-white p-6">
      <h2 className="font-playfair text-xl font-semibold">Weekly availability</h2>
      <p className="text-sm text-zinc-500">Toggle days and set hours.</p>
      <div className="mt-6 space-y-3">
        {DAYS.map((label, idx) => {
          const slot = slots.find((s) => s.day_of_week === idx);
          const enabled = !!slot;
          return (
            <div key={idx} className="flex flex-col gap-3 rounded-xl border border-zinc-200/70 p-4 sm:flex-row sm:items-center">
              <div className="flex w-32 items-center gap-3">
                <Switch checked={enabled} onCheckedChange={() => toggleDay(idx)} data-testid={`avail-day-${idx}`} />
                <span className="font-medium text-sm">{label}</span>
              </div>
              {enabled ? (
                <div className="flex flex-1 items-center gap-2 text-sm">
                  <Input type="time" value={slot.start_time} onChange={(e) => updateSlot(idx, "start_time", e.target.value)} className="w-32" data-testid={`avail-start-${idx}`} />
                  <span className="text-zinc-400">to</span>
                  <Input type="time" value={slot.end_time} onChange={(e) => updateSlot(idx, "end_time", e.target.value)} className="w-32" data-testid={`avail-end-${idx}`} />
                </div>
              ) : <span className="text-sm text-zinc-400">Closed</span>}
            </div>
          );
        })}
      </div>
      <Button onClick={save} disabled={loading} className="mt-6 bg-emerald-600 hover:bg-emerald-700" data-testid="save-availability">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save availability"}
      </Button>
    </div>
  );
}

/* ------------- Bookings ------------- */
function BookingsPanel({ bookings }) {
  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-white">
      <div className="border-b border-zinc-200/70 p-5">
        <h2 className="font-playfair text-xl font-semibold">All bookings</h2>
        <p className="text-sm text-zinc-500">Newest first.</p>
      </div>
      <div className="divide-y divide-zinc-200/70">
        {bookings.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">No bookings yet.</div>
        ) : bookings.map((b) => (
          <div key={b.id} className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-5" data-testid={`booking-row-${b.id}`}>
            <div className="sm:col-span-2">
              <p className="font-medium text-zinc-900">{b.guest_name}</p>
              <p className="text-xs text-zinc-500">{b.guest_email}</p>
            </div>
            <div>
              <p className="text-sm">{b.service_name}</p>
              <p className="text-xs text-zinc-500">{b.duration_minutes} min · {formatPrice(b.price_cents, b.currency)}</p>
            </div>
            <div>
              <p className="text-sm font-medium">{b.date}</p>
              <p className="text-xs text-zinc-500">{b.start_time} – {b.end_time}</p>
            </div>
            <div className="text-right">
              <Badge className={b.status === "confirmed" ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-100"}>
                {b.status}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------- Profile ------------- */
function ProfilePanel({ biz, reload }) {
  const [form, setForm] = useState({
    name: biz.name,
    description: biz.description || "",
    category: biz.category,
    timezone: biz.timezone,
    location: biz.location || "",
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      await api.post("/me/business/photo", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Photo uploaded");
      reload();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.put("/me/business", form);
      toast.success("Profile saved");
      reload();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="lg:col-span-1">
        <div className="rounded-2xl border border-zinc-200/70 bg-white p-6">
          <h3 className="font-medium">Profile photo</h3>
          <div className="mt-4 grid h-44 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100">
            {biz.photo_url ? (
              <img src={fileUrl(biz.photo_url)} alt="" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-10 w-10 text-emerald-600/40" />
            )}
          </div>
          <label className="mt-4 block cursor-pointer">
            <input type="file" accept="image/*" className="hidden" onChange={upload} data-testid="upload-photo-input" />
            <span className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              {uploading ? "Uploading…" : "Upload photo"}
            </span>
          </label>
        </div>
      </div>
      <form onSubmit={save} className="lg:col-span-2 space-y-4 rounded-2xl border border-zinc-200/70 bg-white p-6">
        <h3 className="font-medium">Business details</h3>
        <div>
          <Label>Business name</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" data-testid="profile-name" />
        </div>
        <div>
          <Label>Description</Label>
          <Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1" data-testid="profile-description" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Timezone</Label>
            <Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="mt-1" />
          </div>
        </div>
        <div>
          <Label>Location</Label>
          <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="mt-1" data-testid="profile-location" />
        </div>
        <div className="rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600">
          Public URL: <code className="font-mono text-emerald-700">/b/{biz.slug}</code>
        </div>
        <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="profile-save">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
        </Button>
      </form>
    </div>
  );
}

/* ------------- Plan ------------- */
function PlanPanel({ user, refreshUser, reload, stats }) {
  const isPaid = user?.plan === "paid";
  const [redirecting, setRedirecting] = useState(false);

  const upgrade = async () => {
    setRedirecting(true);
    try {
      const { data } = await api.post("/payments/checkout", { item_type: "plan", package_slug: "paid", origin_url: window.location.origin });
      window.location.href = data.checkout_url;
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail) || "Could not start checkout");
      setRedirecting(false);
    }
  };

  const cancel = async () => {
    if (!confirm("Downgrade to Free plan?")) return;
    await api.post("/me/plan/cancel");
    await refreshUser();
    await reload();
    toast.success("Downgraded to Free.");
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <PlanCard
        name="Free"
        price="$0"
        active={!isPaid}
        features={[
          `Up to ${stats?.limit_services ?? 10} active services`,
          `Up to ${stats?.limit_bookings_per_month ?? 10} bookings / month`,
          "Public marketplace listing",
          "Mock email confirmations",
          "“Powered by ReservePro” badge",
        ]}
        cta={isPaid ? <Button variant="outline" onClick={cancel} data-testid="downgrade-btn">Downgrade</Button> : <Button variant="outline" disabled>Current plan</Button>}
      />
      <PlanCard
        name="Paid"
        price="$29 /mo"
        accent
        active={isPaid}
        features={[
          "Unlimited services & bookings",
          "Buffer times between bookings",
          "Multi-staff (coming soon)",
          "Advanced analytics",
          "Reschedule / cancel automation",
          "Custom branding, remove badge",
          "Integrations (calendar, Zoom)",
        ]}
        cta={
          isPaid ? (
            <Button variant="outline" disabled>You're on Paid</Button>
          ) : (
            <Button onClick={upgrade} disabled={redirecting} className="bg-amber-500 hover:bg-amber-600 text-white" data-testid="upgrade-btn">
              {redirecting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1 h-4 w-4" />} Upgrade with Stripe
            </Button>
          )
        }
      />
      <div className="lg:col-span-2">
        <FeaturedPanel />
      </div>
    </div>
  );
}

function FeaturedPanel() {
  const [biz, setBiz] = useState(null);
  const [settings, setSettings] = useState(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    api.get("/me/business").then((r) => setBiz(r.data)).catch(() => {});
    api.get("/site/settings").then((r) => setSettings(r.data)).catch(() => {});
  }, []);

  const apply = async () => {
    setRedirecting(true);
    try {
      const { data } = await api.post("/payments/checkout", { item_type: "featured", origin_url: window.location.origin });
      window.location.href = data.checkout_url;
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail) || "Could not start checkout");
      setRedirecting(false);
    }
  };

  const price = ((settings?.featured_price_cents ?? 4900) / 100).toFixed(0);
  const days = settings?.featured_days ?? 30;
  const active = biz?.is_featured;

  return (
    <div className="rounded-3xl border border-amber-300 bg-gradient-to-br from-amber-50 via-white to-amber-50/50 p-7" data-testid="featured-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-amber-400 text-white"><Star className="h-4 w-4 fill-current" /></span>
            <h3 className="font-playfair text-2xl font-semibold">Featured Spotlight</h3>
            {active && <Badge className="bg-amber-500 text-white hover:bg-amber-500" data-testid="featured-active-badge">Active</Badge>}
          </div>
          {active ? (
            <p className="mt-2 text-sm text-zinc-700">
              Your business is pinned to the top of the marketplace with a gold ribbon until{" "}
              <strong>{biz.featured_until ? new Date(biz.featured_until).toLocaleDateString() : "—"}</strong>.
              You can extend it anytime — extra days stack on.
            </p>
          ) : (
            <p className="mt-2 max-w-xl text-sm text-zinc-700">
              Get a gold ribbon on your listing and pin your business to the top of the marketplace for {days} days. More eyes, more bookings.
            </p>
          )}
        </div>
        <Button onClick={apply} disabled={redirecting} className="bg-amber-500 hover:bg-amber-600 text-white" data-testid="apply-featured-btn">
          {redirecting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Star className="mr-1 h-4 w-4" />}
          {active ? `Extend ${days} days — $${price}` : `Get Featured — $${price}`}
        </Button>
      </div>
    </div>
  );
}

/* ------------- Reviews ------------- */
function ReviewsPanel() {
  const [reviews, setReviews] = useState(null);
  const [replyingId, setReplyingId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api.get("/me/reviews").then((r) => setReviews(r.data)).catch(() => setReviews([]));
  useEffect(() => { load(); }, []);

  const submitReply = async (id) => {
    if (!replyText.trim()) return;
    setBusy(true);
    try {
      await api.post(`/me/reviews/${id}/reply`, { text: replyText.trim() });
      toast.success("Reply posted");
      setReplyingId(null);
      setReplyText("");
      load();
    } catch (e) {
      toast.error(formatErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  if (!reviews) return <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />;

  return (
    <div className="space-y-4" data-testid="owner-reviews-panel">
      {reviews.length === 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500" data-testid="no-owner-reviews">
          No reviews yet. Once customers review their bookings, they'll show up here.
        </div>
      )}
      {reviews.map((r) => (
        <div key={r.id} className="rounded-2xl border border-zinc-200/70 bg-white p-5" data-testid={`owner-review-${r.id}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-zinc-900">{r.author_name}</p>
              <p className="text-xs text-zinc-500">{r.service_name} · {new Date(r.created_at).toLocaleDateString()}</p>
            </div>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className={`h-4 w-4 ${n <= r.rating ? "fill-amber-400 text-amber-400" : "text-zinc-200"}`} />
              ))}
            </div>
          </div>
          {r.comment && <p className="mt-2 text-sm text-zinc-700">{r.comment}</p>}

          {r.reply ? (
            <div className="mt-3 rounded-xl border-l-4 border-emerald-500 bg-emerald-50/60 p-3" data-testid={`owner-reply-${r.id}`}>
              <p className="text-xs font-semibold text-emerald-800">Your reply · {new Date(r.reply.replied_at).toLocaleDateString()}</p>
              <p className="mt-1 text-sm text-zinc-700">{r.reply.text}</p>
            </div>
          ) : replyingId === r.id ? (
            <div className="mt-3">
              <Textarea rows={2} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write a public reply…" data-testid={`reply-input-${r.id}`} />
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={() => submitReply(r.id)} disabled={busy} className="bg-emerald-600 hover:bg-emerald-700" data-testid={`reply-submit-${r.id}`}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Post reply"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setReplyingId(null); setReplyText(""); }}>Cancel</Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="mt-3 border-zinc-300" onClick={() => { setReplyingId(r.id); setReplyText(""); }} data-testid={`reply-btn-${r.id}`}>
              Reply publicly
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

/* ------------- Payments ------------- */
function PaymentsPanel() {
  const [txns, setTxns] = useState(null);
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    api.get("/me/payments").then((r) => setTxns(r.data)).catch(() => setTxns([]));
  }, []);

  if (!txns) return <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />;

  const statusStyle = (s) =>
    s === "paid" ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
    : s === "pending" ? "bg-amber-100 text-amber-700 hover:bg-amber-100"
    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-100";

  return (
    <div data-testid="payments-panel">
      {txns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500" data-testid="no-payments">
          No payments yet. Plan upgrades and featured purchases will appear here.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white">
          <div className="hidden grid-cols-12 gap-3 border-b border-zinc-200/70 px-5 py-3 text-xs font-medium uppercase tracking-wide text-zinc-500 sm:grid">
            <div className="col-span-3">Item</div>
            <div className="col-span-3">Date</div>
            <div className="col-span-2">Amount</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2"></div>
          </div>
          {txns.map((t) => (
            <div key={t.session_id} className="grid grid-cols-2 items-center gap-3 border-b border-zinc-100 px-5 py-3 text-sm sm:grid-cols-12" data-testid={`payment-row-${t.session_id.slice(-8)}`}>
              <div className="col-span-2 font-medium text-zinc-900 sm:col-span-3">
                {t.item_type === "featured" ? "Featured Spotlight" : `${(t.package_slug || "Paid").replace(/^./, (c) => c.toUpperCase())} Plan`}
                {t.item_type === "plan" && <span className="ml-1 text-xs font-normal text-zinc-400">(monthly)</span>}
              </div>
              <div className="text-zinc-600 sm:col-span-3">{new Date(t.created_at).toLocaleString()}</div>
              <div className="font-medium sm:col-span-2">{formatPrice(t.amount, t.currency?.toUpperCase())}</div>
              <div className="sm:col-span-2"><Badge className={statusStyle(t.payment_status)}>{t.payment_status}</Badge></div>
              <div className="col-span-2 text-right sm:col-span-2">
                {t.payment_status === "paid" && (
                  <Button size="sm" variant="outline" className="border-zinc-300" onClick={() => setReceipt(t)} data-testid={`receipt-btn-${t.session_id.slice(-8)}`}>
                    Receipt
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent className="sm:max-w-md" data-testid="receipt-dialog">
          <DialogHeader><DialogTitle className="font-playfair">Receipt</DialogTitle></DialogHeader>
          {receipt && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-zinc-50 p-4">
                <div className="flex justify-between py-1"><span className="text-zinc-500">Item</span><span className="font-medium">{receipt.item_type === "featured" ? "Featured Spotlight (30 days)" : "Paid Plan (monthly)"}</span></div>
                <div className="flex justify-between py-1"><span className="text-zinc-500">Amount</span><span className="font-medium">{formatPrice(receipt.amount, receipt.currency?.toUpperCase())}</span></div>
                <div className="flex justify-between py-1"><span className="text-zinc-500">Date</span><span className="font-medium">{new Date(receipt.created_at).toLocaleString()}</span></div>
                <div className="flex justify-between py-1"><span className="text-zinc-500">Status</span><span className="font-medium capitalize">{receipt.payment_status}</span></div>
                <div className="flex justify-between gap-4 py-1"><span className="text-zinc-500">Reference</span><span className="truncate font-mono text-xs">{receipt.session_id}</span></div>
              </div>
              <p className="text-xs text-zinc-400">Paid via Stripe. A Stripe email receipt is also sent to your billing email.</p>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setReceipt(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlanCard({ name, price, features, active, cta, accent }) {
  return (
    <div className={`rounded-3xl border p-7 ${accent ? "border-amber-300 bg-gradient-to-br from-amber-50 to-white" : "border-zinc-200/70 bg-white"}`}>
      <div className="flex items-center justify-between">
        <h3 className="font-playfair text-2xl font-semibold">{name}</h3>
        {active && <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Active</Badge>}
      </div>
      <p className="mt-1 font-playfair text-3xl font-bold">{price}</p>
      <ul className="mt-5 space-y-2 text-sm">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
            <span className="text-zinc-700">{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-6">{cta}</div>
    </div>
  );
}

/* ------------- Staff ------------- */
const STAFF_ROLE_LABELS = {
  owner: "Owner",
  manager: "Manager",
  staff: "Staff",
  viewer: "Read-only",
};
const STAFF_ROLE_HINT = {
  owner: "Full access · cannot be edited",
  manager: "Manage services, bookings, staff",
  staff: "View assigned bookings",
  viewer: "Read-only access",
};

function StaffPanel({ staff, reload, stats }) {
  const multiStaffAllowed = !!stats?.package_features?.multi_staff;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200/70 p-5">
        <div>
          <h2 className="font-playfair text-xl font-semibold">Team & staff</h2>
          <p className="text-sm text-zinc-500">Add team members and assign roles.</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={!multiStaffAllowed && staff.length >= 1} data-testid="add-staff-btn">
              <Plus className="mr-1 h-4 w-4" /> Add member
            </Button>
          </DialogTrigger>
          <StaffForm editing={editing} onClose={() => setOpen(false)} onSaved={reload} />
        </Dialog>
      </div>
      {!multiStaffAllowed && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
          <Lock className="h-4 w-4" /> Multi-staff is a Paid plan feature. Upgrade to add more team members.
        </div>
      )}
      <div className="border-b border-zinc-100 bg-zinc-50/60 px-5 py-2 text-xs text-zinc-500">
        Staff logins are coming soon — for now this is a directory you can reference internally.
      </div>
      <div className="divide-y divide-zinc-200/70">
        {staff.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            <Users className="mx-auto mb-2 h-6 w-6 text-zinc-400" />
            No team members yet.
          </div>
        ) : staff.map((m) => (
          <div key={m.id} className="flex items-start justify-between gap-4 p-5" data-testid={`staff-row-${m.id}`}>
            <div className="flex flex-1 items-start gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-100 text-emerald-700 font-medium">
                {m.name?.[0]?.toUpperCase() || "?"}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-zinc-900">{m.name}</h3>
                  {!m.is_active && <Badge variant="outline" className="text-xs">Inactive</Badge>}
                  {m.user_id && <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 text-[10px]">Joined</Badge>}
                  {m.invite_token && !m.user_id && <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700">Invite pending</Badge>}
                </div>
                {m.position && <p className="text-sm text-zinc-600">{m.position}</p>}
                {m.email && <p className="text-xs text-zinc-500">{m.email}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className={
                m.role === "manager" ? "bg-indigo-100 text-indigo-700 hover:bg-indigo-100" :
                m.role === "viewer" ? "bg-zinc-100 text-zinc-600 hover:bg-zinc-100" :
                m.role === "owner" ? "bg-amber-100 text-amber-800 hover:bg-amber-100" :
                "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
              }>
                {STAFF_ROLE_LABELS[m.role] || m.role}
              </Badge>
              {m.email && !m.user_id && (
                <Button
                  variant="ghost"
                  size="icon"
                  data-testid={`invite-staff-${m.id}`}
                  onClick={async () => {
                    try {
                      const { data } = await api.post(`/me/staff/${m.id}/invite`);
                      const fullLink = `${window.location.origin}${data.invite_link}`;
                      try { await navigator.clipboard.writeText(fullLink); } catch {}
                      toast.success("Invite sent. Link copied to clipboard.");
                      reload();
                    } catch (err) {
                      toast.error(formatErr(err.response?.data?.detail) || "Failed");
                    }
                  }}
                  title="Send invite (mock email + copy link)"
                >
                  <Mail className="h-4 w-4" />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => { setEditing(m); setOpen(true); }} data-testid={`edit-staff-${m.id}`}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={async () => {
                if (!confirm(`Remove ${m.name}?`)) return;
                await api.delete(`/me/staff/${m.id}`);
                toast.success("Removed");
                reload();
              }} data-testid={`delete-staff-${m.id}`}>
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StaffForm({ editing, onClose, onSaved }) {
  const [form, setForm] = useState(editing || { name: "", email: "", role: "staff", position: "", is_active: true });
  const [loading, setLoading] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = { ...form, email: form.email || null };
      if (editing) await api.put(`/me/staff/${editing.id}`, payload);
      else await api.post("/me/staff", payload);
      toast.success(editing ? "Member updated" : "Member added");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-md" data-testid="staff-form-dialog">
      <DialogHeader><DialogTitle className="font-playfair">{editing ? "Edit team member" : "New team member"}</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-3">
        <div>
          <Label>Name *</Label>
          <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" data-testid="staff-name" />
        </div>
        <div>
          <Label>Email (optional)</Label>
          <Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" data-testid="staff-email" placeholder="jane@example.com" />
        </div>
        <div>
          <Label>Position</Label>
          <Input value={form.position || ""} onChange={(e) => setForm({ ...form, position: e.target.value })} placeholder="Stylist, Therapist…" className="mt-1" data-testid="staff-position" />
        </div>
        <div>
          <Label>Role</Label>
          <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
            <SelectTrigger className="mt-1" data-testid="staff-role"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="manager">Manager — full access (no business delete)</SelectItem>
              <SelectItem value="staff">Staff — limited operational access</SelectItem>
              <SelectItem value="viewer">Read-only — view only</SelectItem>
            </SelectContent>
          </Select>
          <p className="mt-1 text-xs text-zinc-500">{STAFF_ROLE_HINT[form.role]}</p>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
          <Label>Active</Label>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="staff-save">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : (editing ? "Save" : "Add member")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
