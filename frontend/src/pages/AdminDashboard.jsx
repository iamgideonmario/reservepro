import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { api, fileUrl, formatErr, formatPrice } from "@/lib/api";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Loader2,
  ShieldCheck,
  Users,
  Package,
  Image as ImageIcon,
  Settings as SettingsIcon,
  Building2,
  Plus,
  Trash2,
  Pencil,
  Crown,
  Star,
} from "lucide-react";

const PERMISSION_LABELS = {
  manage_users: "Manage users",
  manage_packages: "Manage packages",
  manage_banners: "Manage banners & ads",
  manage_settings: "Manage site settings",
  manage_businesses: "Manage businesses",
};

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [adminMe, setAdminMe] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user || (user.role !== "admin" && user.role !== "super_admin")) {
      navigate("/");
      return;
    }
    Promise.all([api.get("/admin/me"), api.get("/admin/stats")])
      .then(([m, s]) => {
        setAdminMe(m.data);
        setStats(s.data);
      })
      .finally(() => setLoading(false));
  }, [user, authLoading, navigate]);

  if (loading || authLoading) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-emerald-600" /></div>;
  }

  const can = (p) => adminMe?.role === "super_admin" || adminMe?.permissions?.includes(p);

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-playfair text-3xl font-semibold text-zinc-900 sm:text-4xl" data-testid="admin-title">
              {adminMe?.role === "super_admin" ? "Super Admin" : "Admin"} Console
            </h1>
            <p className="mt-1 text-sm text-zinc-500">Manage the platform, packages, banners, and businesses.</p>
          </div>
          <Badge className="bg-indigo-100 text-indigo-700 hover:bg-indigo-100">
            <ShieldCheck className="mr-1 h-3 w-3" /> {adminMe?.role.replace("_", " ")}
          </Badge>
        </div>

        {stats && (
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Stat label="Users" value={stats.total_users} hint={`${stats.owners} owners`} />
            <Stat label="Businesses" value={stats.businesses} hint={`${stats.paid_owners} paid`} />
            <Stat label="Bookings" value={stats.bookings} hint="all time" />
            <Stat label="Customers" value={stats.customers} hint="signed up" />
            <Stat label="Admins" value={stats.admins} hint="incl. super" />
          </div>
        )}

        <Tabs defaultValue={can("manage_packages") ? "packages" : can("manage_banners") ? "banners" : "businesses"} className="mt-8">
          <TabsList className="bg-white border border-zinc-200 overflow-x-auto" data-testid="admin-tabs">
            {can("manage_packages") && <TabsTrigger value="packages"><Package className="mr-1 h-4 w-4" /> Packages</TabsTrigger>}
            {can("manage_banners") && <TabsTrigger value="banners"><ImageIcon className="mr-1 h-4 w-4" /> Banners</TabsTrigger>}
            {can("manage_businesses") && <TabsTrigger value="businesses"><Building2 className="mr-1 h-4 w-4" /> Businesses</TabsTrigger>}
            {can("manage_settings") && <TabsTrigger value="settings"><SettingsIcon className="mr-1 h-4 w-4" /> Site settings</TabsTrigger>}
            {can("manage_users") && <TabsTrigger value="admins"><Users className="mr-1 h-4 w-4" /> Admins</TabsTrigger>}
          </TabsList>

          {can("manage_packages") && <TabsContent value="packages" className="mt-6"><PackagesPanel /></TabsContent>}
          {can("manage_banners") && <TabsContent value="banners" className="mt-6"><BannersPanel /></TabsContent>}
          {can("manage_businesses") && <TabsContent value="businesses" className="mt-6"><BusinessesPanel /></TabsContent>}
          {can("manage_settings") && <TabsContent value="settings" className="mt-6"><SettingsPanel /></TabsContent>}
          {can("manage_users") && <TabsContent value="admins" className="mt-6"><AdminsPanel adminMe={adminMe} /></TabsContent>}
        </Tabs>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-white p-5">
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</span>
      <div className="mt-1 font-playfair text-3xl font-semibold text-zinc-900">{value}</div>
      <div className="text-xs text-zinc-500">{hint}</div>
    </div>
  );
}

/* --------- Packages --------- */
function PackagesPanel() {
  const [pkgs, setPkgs] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = () => api.get("/admin/packages").then((r) => setPkgs(r.data));
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <p className="text-sm text-zinc-500">{pkgs.length} packages</p>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button className="bg-emerald-600 hover:bg-emerald-700" data-testid="add-package-btn">
              <Plus className="mr-1 h-4 w-4" /> New package
            </Button>
          </DialogTrigger>
          <PackageDialog editing={editing} onClose={() => setOpen(false)} onSaved={load} />
        </Dialog>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {pkgs.map((p) => (
          <div key={p.slug} className="rounded-2xl border border-zinc-200/70 bg-white p-5" data-testid={`pkg-card-${p.slug}`}>
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-playfair text-xl font-semibold">{p.name}</h3>
                  {p.is_system && <Badge variant="secondary" className="text-xs">System</Badge>}
                  {!p.is_active && <Badge variant="outline" className="text-xs">Inactive</Badge>}
                </div>
                <p className="mt-1 font-playfair text-2xl font-bold text-emerald-700">{p.monthly_price_cents === 0 ? "Free" : formatPrice(p.monthly_price_cents)}/mo</p>
                <p className="text-xs text-zinc-500">slug: {p.slug}</p>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" onClick={() => { setEditing(p); setOpen(true); }} data-testid={`edit-pkg-${p.slug}`}>
                  <Pencil className="h-4 w-4" />
                </Button>
                {!p.is_system && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={async () => {
                      if (!confirm(`Delete package ${p.name}?`)) return;
                      await api.delete(`/admin/packages/${p.slug}`);
                      toast.success("Deleted");
                      load();
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                )}
              </div>
            </div>
            <ul className="mt-3 space-y-1 text-sm text-zinc-700">
              <li>Max services: <b>{p.max_services ?? "Unlimited"}</b></li>
              <li>Max bookings / month: <b>{p.max_bookings_per_month ?? "Unlimited"}</b></li>
              <li>Hide “Powered by”: <b>{p.hide_powered_by ? "Yes" : "No"}</b></li>
              <li>Show ads on biz page: <b>{p.show_ads_on_business_page ? "Yes" : "No"}</b></li>
              <li className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(p.features || {}).filter(([_, v]) => v).map(([k]) => (
                  <Badge key={k} variant="secondary" className="text-xs">{k}</Badge>
                ))}
              </li>
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function PackageDialog({ editing, onClose, onSaved }) {
  const initial = editing || {
    name: "",
    slug: "",
    monthly_price_cents: 0,
    max_services: 10,
    max_bookings_per_month: 10,
    features: { buffer_time: false, multi_staff: false, custom_branding: false, analytics: false, integrations: false },
    hide_powered_by: false,
    show_ads_on_business_page: true,
    is_active: true,
    sort_order: 99,
  };
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(false);

  const toggleFeature = (k, v) => setForm({ ...form, features: { ...form.features, [k]: v } });

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        ...form,
        monthly_price_cents: Number(form.monthly_price_cents),
        max_services: form.max_services === "" || form.max_services === null ? null : Number(form.max_services),
        max_bookings_per_month: form.max_bookings_per_month === "" || form.max_bookings_per_month === null ? null : Number(form.max_bookings_per_month),
        sort_order: Number(form.sort_order || 99),
      };
      if (editing) await api.put(`/admin/packages/${editing.slug}`, payload);
      else await api.post("/admin/packages", payload);
      toast.success(editing ? "Package updated" : "Package created");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-lg" data-testid="package-dialog">
      <DialogHeader><DialogTitle className="font-playfair">{editing ? `Edit ${editing.name}` : "New package"}</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Name</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="pkg-name" className="mt-1" disabled={editing?.is_system} />
          </div>
          {!editing && (
            <div>
              <Label>Slug</Label>
              <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="gold" className="mt-1" />
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Price (cents/mo)</Label>
            <Input type="number" min={0} value={form.monthly_price_cents} onChange={(e) => setForm({ ...form, monthly_price_cents: e.target.value })} className="mt-1" data-testid="pkg-price" />
          </div>
          <div>
            <Label>Max services</Label>
            <Input type="number" min={0} value={form.max_services ?? ""} placeholder="Unlimited" onChange={(e) => setForm({ ...form, max_services: e.target.value })} className="mt-1" data-testid="pkg-max-services" />
          </div>
          <div>
            <Label>Max bookings/mo</Label>
            <Input type="number" min={0} value={form.max_bookings_per_month ?? ""} placeholder="Unlimited" onChange={(e) => setForm({ ...form, max_bookings_per_month: e.target.value })} className="mt-1" />
          </div>
        </div>
        <div className="rounded-xl bg-zinc-50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Features</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {["buffer_time", "multi_staff", "custom_branding", "analytics", "integrations"].map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <Switch checked={!!form.features?.[k]} onCheckedChange={(v) => toggleFeature(k, v)} data-testid={`pkg-feat-${k}`} />
                {k.replace("_", " ")}
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={!!form.hide_powered_by} onCheckedChange={(v) => setForm({ ...form, hide_powered_by: v })} />
            Hide “Powered by”
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={!!form.show_ads_on_business_page} onCheckedChange={(v) => setForm({ ...form, show_ads_on_business_page: v })} />
            Show ads on business page
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={!!form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
            Active
          </label>
          <div>
            <Label className="text-xs">Sort order</Label>
            <Input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} className="mt-1" />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="pkg-save">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/* --------- Banners --------- */
function BannersPanel() {
  const [banners, setBanners] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = () => api.get("/admin/banners").then((r) => setBanners(r.data));
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <p className="text-sm text-zinc-500">{banners.length} banners</p>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild><Button className="bg-emerald-600 hover:bg-emerald-700" data-testid="add-banner-btn"><Plus className="mr-1 h-4 w-4" /> New banner</Button></DialogTrigger>
          <BannerDialog editing={editing} onClose={() => setOpen(false)} onSaved={load} />
        </Dialog>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {banners.map((b) => (
          <div key={b.id} className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white" data-testid={`banner-row-${b.id}`}>
            <div className="relative h-32 bg-gradient-to-br from-emerald-100 to-teal-100">
              {b.image_path ? <img src={fileUrl(`/api/files/${b.image_path}`)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-zinc-400"><ImageIcon className="h-8 w-8" /></div>}
              <Badge className="absolute right-3 top-3 bg-white/95 text-zinc-700">{b.placement.replace("_", " ")}</Badge>
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-medium">{b.title}</h3>
                  <p className="text-xs text-zinc-500">target: {b.target_audience}</p>
                  {b.link_url && <a href={b.link_url} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline">{b.link_url}</a>}
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={b.is_active}
                    onCheckedChange={async (v) => {
                      await api.put(`/admin/banners/${b.id}`, { is_active: v });
                      load();
                    }}
                    data-testid={`banner-active-${b.id}`}
                  />
                  <Button variant="ghost" size="icon" onClick={() => { setEditing(b); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={async () => {
                    if (!confirm("Delete banner?")) return;
                    await api.delete(`/admin/banners/${b.id}`);
                    load();
                  }}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BannerDialog({ editing, onClose, onSaved }) {
  const initial = editing || {
    title: "",
    link_url: "",
    placement: "homepage_top",
    target_audience: "all",
    is_active: true,
    sort_order: 0,
  };
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let banner = editing;
      if (!editing) {
        const { data } = await api.post("/admin/banners", { ...form, sort_order: Number(form.sort_order || 0) });
        banner = data;
      } else {
        await api.put(`/admin/banners/${editing.id}`, { ...form, sort_order: Number(form.sort_order || 0) });
      }
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/admin/banners/${banner.id}/photo`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      }
      toast.success("Saved");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-md" data-testid="banner-dialog">
      <DialogHeader><DialogTitle className="font-playfair">{editing ? "Edit banner" : "New banner"}</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-3">
        <div><Label>Title</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1" data-testid="banner-title" /></div>
        <div><Label>Link URL</Label><Input value={form.link_url} onChange={(e) => setForm({ ...form, link_url: e.target.value })} placeholder="https://…" className="mt-1" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Placement</Label>
            <Select value={form.placement} onValueChange={(v) => setForm({ ...form, placement: v })}>
              <SelectTrigger className="mt-1" data-testid="banner-placement"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="homepage_top">Homepage top</SelectItem>
                <SelectItem value="homepage_sidebar">Homepage sidebar</SelectItem>
                <SelectItem value="between_cards">Between cards (free businesses)</SelectItem>
                <SelectItem value="business_page">Business page (free businesses)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Target</Label>
            <Select value={form.target_audience} onValueChange={(v) => setForm({ ...form, target_audience: v })}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                <SelectItem value="free_users">Free businesses only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Image</Label>
          <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0])} className="mt-1" data-testid="banner-file" />
          {editing?.image_path && !file && <p className="mt-1 text-xs text-zinc-500">Keep existing image (upload new to replace)</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="banner-save">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/* --------- Businesses --------- */
function BusinessesPanel() {
  const [items, setItems] = useState([]);
  const [pkgs, setPkgs] = useState([]);

  const load = () => Promise.all([api.get("/admin/businesses"), api.get("/admin/packages")]).then(([b, p]) => { setItems(b.data); setPkgs(p.data); });
  useEffect(() => { load(); }, []);

  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-white">
      <div className="grid grid-cols-12 gap-3 border-b border-zinc-200/70 px-5 py-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
        <div className="col-span-3">Business</div>
        <div className="col-span-3">Owner</div>
        <div className="col-span-2">Category</div>
        <div className="col-span-2">Package</div>
        <div className="col-span-2">Featured</div>
      </div>
      {items.map((b) => (
        <div key={b.id} className="grid grid-cols-12 items-center gap-3 border-b border-zinc-100 px-5 py-3 text-sm" data-testid={`biz-row-${b.slug}`}>
          <div className="col-span-3">
            <div className="font-medium text-zinc-900">{b.name}</div>
            <div className="text-xs text-zinc-500">/b/{b.slug}</div>
          </div>
          <div className="col-span-3 truncate text-zinc-700">{b.owner_email}</div>
          <div className="col-span-2 text-zinc-600">{b.category}</div>
          <div className="col-span-2">
            <Select
              value={b.owner_package || "free"}
              onValueChange={async (v) => {
                await api.put(`/admin/businesses/${b.slug}/package`, { package_slug: v });
                toast.success("Package updated");
                load();
              }}
            >
              <SelectTrigger className="h-9" data-testid={`biz-pkg-${b.slug}`}><SelectValue /></SelectTrigger>
              <SelectContent>{pkgs.map((p) => <SelectItem key={p.slug} value={p.slug}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <button
              onClick={async () => {
                await api.put(`/admin/businesses/${b.slug}/featured`, { is_featured: !b.is_featured, days: 30 });
                toast.success(b.is_featured ? "Featured removed" : "Business featured for 30 days");
                load();
              }}
              data-testid={`biz-featured-${b.slug}`}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                b.is_featured
                  ? "border-amber-400 bg-amber-100 text-amber-700 hover:bg-amber-200"
                  : "border-zinc-300 text-zinc-500 hover:border-amber-300 hover:text-amber-600"
              }`}
            >
              <Star className={`h-3 w-3 ${b.is_featured ? "fill-current" : ""}`} />
              {b.is_featured ? "Featured" : "Feature"}
            </button>
            {b.is_featured && b.featured_until && (
              <div className="mt-1 text-[10px] text-zinc-400">until {new Date(b.featured_until).toLocaleDateString()}</div>
            )}
          </div>
        </div>
      ))}
      {items.length === 0 && <div className="p-10 text-center text-sm text-zinc-500">No businesses yet.</div>}
    </div>
  );
}

/* --------- Settings --------- */
function SettingsPanel() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { api.get("/admin/settings").then((r) => setForm(r.data)); }, []);

  if (!form) return <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />;

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.put("/admin/settings", {
        brand_name: form.brand_name,
        hero_title: form.hero_title,
        hero_subtitle: form.hero_subtitle,
        tagline: form.tagline,
        primary_color: form.primary_color,
        footer_text: form.footer_text,
        featured_categories: form.featured_categories,
        featured_price_cents: parseInt(form.featured_price_cents) || 4900,
        featured_days: parseInt(form.featured_days) || 30,
      });
      toast.success("Settings saved");
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-zinc-200/70 bg-white p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div><Label>Brand name</Label><Input value={form.brand_name || ""} onChange={(e) => setForm({ ...form, brand_name: e.target.value })} className="mt-1" data-testid="setting-brand" /></div>
        <div>
          <Label>Primary color</Label>
          <div className="mt-1 flex items-center gap-2">
            <input type="color" value={form.primary_color || "#059669"} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} className="h-10 w-14 rounded border" />
            <Input value={form.primary_color || ""} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} data-testid="setting-color" />
          </div>
        </div>
      </div>
      <div><Label>Tagline (small badge above hero)</Label><Input value={form.tagline || ""} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="mt-1" data-testid="setting-tagline" /></div>
      <div><Label>Hero title</Label><Input value={form.hero_title || ""} onChange={(e) => setForm({ ...form, hero_title: e.target.value })} className="mt-1" data-testid="setting-hero-title" /></div>
      <div><Label>Hero subtitle</Label><Textarea rows={3} value={form.hero_subtitle || ""} onChange={(e) => setForm({ ...form, hero_subtitle: e.target.value })} className="mt-1" data-testid="setting-hero-subtitle" /></div>
      <div><Label>Footer text</Label><Input value={form.footer_text || ""} onChange={(e) => setForm({ ...form, footer_text: e.target.value })} className="mt-1" /></div>
      <div>
        <Label>Featured categories (comma separated)</Label>
        <Input
          value={(form.featured_categories || []).join(", ")}
          onChange={(e) => setForm({ ...form, featured_categories: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
          className="mt-1"
          data-testid="setting-featured-cats"
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label>Featured spotlight price (cents)</Label>
          <Input type="number" value={form.featured_price_cents ?? 4900} onChange={(e) => setForm({ ...form, featured_price_cents: e.target.value })} className="mt-1" data-testid="setting-featured-price" />
          <p className="mt-1 text-xs text-zinc-400">What businesses pay to get the gold ribbon. ${((parseInt(form.featured_price_cents) || 4900) / 100).toFixed(2)}</p>
        </div>
        <div>
          <Label>Featured duration (days)</Label>
          <Input type="number" value={form.featured_days ?? 30} onChange={(e) => setForm({ ...form, featured_days: e.target.value })} className="mt-1" data-testid="setting-featured-days" />
        </div>
      </div>
      <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="settings-save">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save settings"}
      </Button>
    </form>
  );
}

/* --------- Admins (super_admin only) --------- */
function AdminsPanel({ adminMe }) {
  const [users, setUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const isSuper = adminMe?.role === "super_admin";

  const load = () => api.get("/admin/users").then((r) => setUsers(r.data));
  useEffect(() => { load(); }, []);

  const admins = users.filter((u) => u.role === "admin" || u.role === "super_admin");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-500">{admins.length} admins · {users.length} total users</p>
        {isSuper && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button className="bg-emerald-600 hover:bg-emerald-700" data-testid="add-admin-btn"><Plus className="mr-1 h-4 w-4" /> New admin</Button></DialogTrigger>
            <AddAdminDialog onClose={() => setOpen(false)} onSaved={load} />
          </Dialog>
        )}
      </div>
      <div className="rounded-2xl border border-zinc-200/70 bg-white">
        {admins.map((u) => (
          <div key={u.user_id} className="grid grid-cols-12 items-center gap-3 border-b border-zinc-100 px-5 py-3 text-sm" data-testid={`admin-row-${u.user_id}`}>
            <div className="col-span-3">
              <div className="font-medium">{u.name}</div>
              <div className="text-xs text-zinc-500">{u.email}</div>
            </div>
            <div className="col-span-2">
              <Badge className={u.role === "super_admin" ? "bg-amber-100 text-amber-800 hover:bg-amber-100" : "bg-indigo-100 text-indigo-700 hover:bg-indigo-100"}>
                {u.role === "super_admin" ? <><Crown className="mr-1 h-3 w-3" /> super</> : "admin"}
              </Badge>
            </div>
            <div className="col-span-5 text-xs text-zinc-600">{(u.permissions || []).join(" · ") || "—"}</div>
            <div className="col-span-2 text-right">
              {isSuper && u.role === "admin" && (
                <>
                  <EditPermsButton user={u} onSaved={load} />
                  <Button variant="ghost" size="icon" onClick={async () => {
                    if (!confirm(`Delete ${u.email}?`)) return;
                    await api.delete(`/admin/admins/${u.user_id}`);
                    toast.success("Deleted");
                    load();
                  }}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EditPermsButton({ user, onSaved }) {
  const [open, setOpen] = useState(false);
  const [perms, setPerms] = useState(user.permissions || []);
  const allPerms = Object.keys(PERMISSION_LABELS);

  const save = async () => {
    await api.put(`/admin/admins/${user.user_id}/permissions`, { permissions: perms });
    toast.success("Permissions updated");
    setOpen(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="icon" data-testid={`edit-perms-${user.user_id}`}><Pencil className="h-4 w-4" /></Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="font-playfair">Permissions · {user.email}</DialogTitle></DialogHeader>
        <div className="space-y-2">
          {allPerms.map((p) => (
            <label key={p} className="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
              <Switch
                checked={perms.includes(p)}
                onCheckedChange={(v) => setPerms(v ? [...perms, p] : perms.filter((x) => x !== p))}
                data-testid={`perm-${p}`}
              />
              <span className="text-sm">{PERMISSION_LABELS[p]}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} className="bg-emerald-600 hover:bg-emerald-700" data-testid="save-perms-btn">Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddAdminDialog({ onClose, onSaved }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", permissions: [] });
  const [loading, setLoading] = useState(false);
  const allPerms = Object.keys(PERMISSION_LABELS);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/admin/admins", form);
      toast.success("Admin created");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-md" data-testid="add-admin-dialog">
      <DialogHeader><DialogTitle className="font-playfair">New admin</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-3">
        <div><Label>Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" data-testid="new-admin-name" /></div>
        <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" data-testid="new-admin-email" /></div>
        <div><Label>Password</Label><Input type="password" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-1" data-testid="new-admin-password" /></div>
        <div className="space-y-2">
          <Label>Permissions</Label>
          {allPerms.map((p) => (
            <label key={p} className="flex items-center gap-2 rounded-lg border border-zinc-200 p-2">
              <Switch
                checked={form.permissions.includes(p)}
                onCheckedChange={(v) => setForm({ ...form, permissions: v ? [...form.permissions, p] : form.permissions.filter((x) => x !== p) })}
              />
              <span className="text-sm">{PERMISSION_LABELS[p]}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700" data-testid="new-admin-save">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
