import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, fileUrl, businessImage } from "@/lib/api";
import { Slider } from "@/components/ui/slider";
import { Search, MapPin, Sparkles, ArrowRight, ShieldCheck, Zap, MousePointerClick, CalendarDays, MailCheck, LayoutGrid, Navigation, LocateFixed, Star } from "lucide-react";

const HERO_TILES = [
  { src: "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=600&q=70&auto=format&fit=crop", title: "Bloom Hair Studio", sub: "Beauty · Brooklyn", alt: "Hair salon" },
  { src: "https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=600&q=70&auto=format&fit=crop", title: "Northside Fitness", sub: "Fitness · Manhattan", alt: "Gym" },
  { src: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=600&q=70&auto=format&fit=crop", title: "Dr. Patel Clinic", sub: "Health · Queens", alt: "Clinic" },
  { src: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=600&q=70&auto=format&fit=crop", title: "MathPath Tutors", sub: "Education · Online", alt: "Tutoring" },
];

export default function Marketplace() {
  const [businesses, setBusinesses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null);
  const [topBanners, setTopBanners] = useState([]);
  const [sideBanners, setSideBanners] = useState([]);
  const [interBanners, setInterBanners] = useState([]);
  const [coords, setCoords] = useState(null);
  const [geoStatus, setGeoStatus] = useState("idle"); // idle | locating | granted | denied
  const [nearYou, setNearYou] = useState([]);
  const [radiusKm, setRadiusKm] = useState(150);

  const requestLocation = () => {
    if (!navigator.geolocation) { setGeoStatus("denied"); return; }
    setGeoStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus("granted");
      },
      () => setGeoStatus("denied"),
      { timeout: 10000, maximumAge: 600000 }
    );
  };

  useEffect(() => { requestLocation(); }, []);

  useEffect(() => {
    if (!coords) return;
    api
      .get("/marketplace/recommendations", { params: { lat: coords.lat, lng: coords.lng, limit: 6, max_km: radiusKm } })
      .then((r) => setNearYou(r.data))
      .catch(() => setNearYou([]));
  }, [coords, radiusKm]);

  useEffect(() => {
    api.get("/marketplace/categories").then((r) => setCategories(["All", ...r.data]));
    api.get("/site/settings").then((r) => setSettings(r.data));
    api.get("/site/banners", { params: { placement: "homepage_top" } }).then((r) => setTopBanners(r.data));
    api.get("/site/banners", { params: { placement: "homepage_sidebar" } }).then((r) => setSideBanners(r.data));
    api.get("/site/banners", { params: { placement: "between_cards" } }).then((r) => setInterBanners(r.data));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = {};
    if (selectedCategory && selectedCategory !== "All") params.category = selectedCategory;
    if (search.trim()) params.search = search.trim();
    if (coords) { params.lat = coords.lat; params.lng = coords.lng; }
    api
      .get("/marketplace/businesses", { params })
      .then((r) => setBusinesses(r.data))
      .finally(() => setLoading(false));
  }, [selectedCategory, search, coords]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/50 via-white to-white">
      <Navbar />

      {topBanners.length > 0 && <BannerStrip banner={topBanners[0]} />}

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-zinc-200/70">
        <div className="absolute inset-0 -z-10 opacity-[0.04] noise-bg" />
        <div className="absolute -top-32 right-0 -z-10 h-[480px] w-[480px] rounded-full bg-emerald-300/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-12 -z-10 h-[420px] w-[420px] rounded-full bg-teal-200/40 blur-3xl" />

        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <Badge className="mb-5 bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                <Sparkles className="mr-1 h-3 w-3" /> {settings?.tagline || "A booking marketplace, reimagined"}
              </Badge>
              <h1 className="font-playfair text-4xl font-semibold leading-tight text-zinc-900 sm:text-5xl lg:text-6xl">
                {renderHeroTitle(settings?.hero_title)}
              </h1>
              <p className="mt-6 max-w-xl text-base text-zinc-600 sm:text-lg">
                {settings?.hero_subtitle || "Discover trusted businesses in your city — barbers, coaches, tutors, dentists, consultants. Pick a time, pay later, and you're set."}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
                  <Input
                    placeholder="Search businesses, services, locations…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-12 pl-10 text-base shadow-sm"
                    data-testid="marketplace-search"
                  />
                </div>
                <Link to="/for-business">
                  <Button size="lg" variant="outline" className="h-12 border-zinc-300" data-testid="hero-for-business-btn">
                    For business <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                </Link>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-zinc-500">
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> No fees for customers</span>
                <span className="inline-flex items-center gap-1.5"><Zap className="h-4 w-4 text-emerald-600" /> Instant confirmation</span>
              </div>
            </div>

            <div className="relative hidden lg:block">
              <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-emerald-200/40 to-teal-100/30 blur-2xl" />
              <div className="relative grid grid-cols-2 gap-4">
                {HERO_TILES.map((t) => (
                  <div key={t.alt} className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                    <img src={t.src} alt={t.alt} loading="lazy" className="h-28 w-full object-cover" />
                    <div className="px-4 py-3">
                      <p className="font-medium text-sm text-zinc-800">{t.title}</p>
                      <p className="text-xs text-zinc-500">{t.sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CATEGORY PILLS */}
      <section className="border-b border-zinc-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex gap-2 overflow-x-auto py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                data-testid={`category-${cat}`}
                className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition ${
                  selectedCategory === cat
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* NEAR YOU */}
      {geoStatus === "granted" && (
        <section className="border-b border-zinc-200/70 bg-emerald-50/40" data-testid="near-you-section">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-600 text-white">
                  <Navigation className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-playfair text-2xl font-semibold text-zinc-900">Near you</h2>
                  <p className="text-xs text-zinc-500">Recommended businesses closest to your location</p>
                </div>
              </div>
              <div className="w-full sm:w-64" data-testid="radius-filter">
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span>Search radius</span>
                  <span className="font-semibold text-emerald-700" data-testid="radius-value">{radiusKm} km</span>
                </div>
                <Slider
                  value={[radiusKm]}
                  onValueChange={(v) => setRadiusKm(v[0])}
                  min={5}
                  max={500}
                  step={5}
                  className="mt-2"
                  data-testid="radius-slider"
                />
              </div>
            </div>
            {nearYou.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-emerald-200 bg-white p-8 text-center text-sm text-zinc-500" data-testid="near-you-empty">
                No businesses within {radiusKm} km. Try widening the radius.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {nearYou.map((biz) => (
                  <BusinessCard key={`near-${biz.id}`} biz={biz} />
                ))}
              </div>
            )}
          </div>
        </section>
      )}
      {geoStatus === "denied" && (
        <div className="border-b border-zinc-200/70 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <p className="flex items-center gap-1.5 text-sm text-zinc-500">
              <LocateFixed className="h-4 w-4 text-emerald-600" /> Enable location to see businesses near you.
            </p>
            <button
              onClick={requestLocation}
              className="text-sm font-medium text-emerald-600 hover:text-emerald-700"
              data-testid="enable-location-btn"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      <HowItWorks />

      {/* LISTING */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-4">
          <div className="lg:col-span-3">
            <div className="mb-6 flex items-end justify-between">
              <h2 className="font-playfair text-2xl font-semibold text-zinc-900 sm:text-3xl">
                {selectedCategory === "All" ? "Featured businesses" : selectedCategory}
              </h2>
              <span className="text-sm text-zinc-500" data-testid="businesses-count">{businesses.length} results</span>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-72 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-50" />
                ))}
              </div>
            ) : businesses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-16 text-center">
                <p className="text-zinc-500">No businesses found. Try a different category or search.</p>
                <Link to="/register?role=owner">
                  <Button className="mt-4 bg-emerald-600 hover:bg-emerald-700" data-testid="empty-cta-create">
                    Be the first to list yours
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {interleaveBanners(businesses, interBanners).map((it) =>
                  it.kind === "banner"
                    ? <BannerCard key={`bn-${it.b.id}`} banner={it.b} />
                    : <BusinessCard key={it.biz.id} biz={it.biz} />
                )}
              </div>
            )}
          </div>

          <aside className="lg:col-span-1 space-y-4 lg:sticky lg:top-24 lg:self-start">
            {sideBanners.map((b) => <BannerCard key={b.id} banner={b} vertical />)}
            <div className="rounded-2xl border border-zinc-200/70 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">For business owners</p>
              <h3 className="mt-2 font-playfair text-xl font-semibold">List your business</h3>
              <p className="mt-1 text-sm text-zinc-600">Free to start. Take bookings in minutes.</p>
              <Link to="/register?role=owner"><Button className="mt-4 w-full bg-emerald-600 hover:bg-emerald-700" data-testid="sidebar-cta">Get started</Button></Link>
            </div>
          </aside>
        </div>
      </section>

      <Footer settings={settings} />
    </div>
  );
}

function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  return `${km} km away`;
}

function renderHeroTitle(title) {
  if (!title) return (<>Find local pros.<br /><span className="text-emerald-600">Book in seconds.</span></>);
  const parts = title.split(/\n|\. /);
  if (parts.length >= 2) {
    return (<>{parts[0].trim()}.<br /><span className="text-emerald-600">{parts.slice(1).join(". ").trim()}</span></>);
  }
  return title;
}

function interleaveBanners(items, banners) {
  if (!banners?.length) return items.map((biz) => ({ kind: "biz", biz }));
  const out = [];
  items.forEach((biz, i) => {
    out.push({ kind: "biz", biz });
    if ((i + 1) % 4 === 0) {
      const bn = banners[Math.floor(i / 4) % banners.length];
      if (bn) out.push({ kind: "banner", b: bn });
    }
  });
  return out;
}

function BannerStrip({ banner }) {
  const inner = (
    <div className="flex items-center gap-4 px-4 py-3">
      {banner.image_path && <img src={fileUrl(`/api/files/${banner.image_path}`)} alt="" className="h-10 w-20 rounded object-cover" />}
      <span className="flex-1 truncate text-sm text-zinc-700">{banner.title}</span>
      <span className="hidden text-xs font-medium text-emerald-600 sm:inline">Learn more →</span>
    </div>
  );
  return banner.link_url ? (
    <a href={banner.link_url} target="_blank" rel="noreferrer" className="block border-b border-zinc-200/70 bg-white hover:bg-zinc-50" data-testid={`banner-top-${banner.id}`}>{inner}</a>
  ) : (
    <div className="border-b border-zinc-200/70 bg-white" data-testid={`banner-top-${banner.id}`}>{inner}</div>
  );
}

function BannerCard({ banner, vertical }) {
  const content = (
    <div className={`overflow-hidden rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 ${vertical ? "" : "h-full"}`} data-testid={`banner-card-${banner.id}`}>
      <div className="relative h-32 bg-gradient-to-br from-amber-100 to-emerald-100">
        {banner.image_path && <img src={fileUrl(`/api/files/${banner.image_path}`)} alt="" className="h-full w-full object-cover" />}
        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-medium text-zinc-500">Sponsored</span>
      </div>
      <div className="p-4">
        <p className="text-sm font-medium text-zinc-800">{banner.title}</p>
        <p className="mt-1 text-xs text-emerald-700">Learn more →</p>
      </div>
    </div>
  );
  return banner.link_url ? <a href={banner.link_url} target="_blank" rel="noreferrer">{content}</a> : content;
}

function BusinessCard({ biz }) {
  return (
    <Link
      to={`/b/${biz.slug}`}
      className={`group relative block overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg ${
        biz.is_featured ? "border-amber-300 ring-1 ring-amber-200" : "border-zinc-200/70 hover:border-emerald-200"
      }`}
      data-testid={`business-card-${biz.slug}`}
    >
      {biz.is_featured && (
        <div className="absolute left-0 top-4 z-10 flex items-center gap-1 rounded-r-full bg-gradient-to-r from-amber-500 to-amber-400 py-1 pl-2.5 pr-3 text-[11px] font-semibold text-white shadow-md" data-testid={`featured-ribbon-${biz.slug}`}>
          <Star className="h-3 w-3 fill-current" /> Featured
        </div>
      )}
      <div className="relative h-40 overflow-hidden bg-gradient-to-br from-emerald-100 to-teal-100">
        <img
          src={businessImage(biz)}
          alt={biz.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute right-3 top-3">
          <Badge className="bg-white/95 text-zinc-700 hover:bg-white shadow-sm">{biz.category}</Badge>
        </div>
        {biz.distance_km != null && (
          <div className="absolute bottom-3 left-3">
            <Badge className="bg-emerald-600 text-white shadow-sm hover:bg-emerald-600" data-testid={`distance-badge-${biz.slug}`}>
              <Navigation className="mr-1 h-3 w-3" /> {formatDistance(biz.distance_km)}
            </Badge>
          </div>
        )}
      </div>
      <div className="p-5">
        <h3 className="font-playfair text-xl font-semibold text-zinc-900 group-hover:text-emerald-700">{biz.name}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          {biz.avg_rating != null && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600" data-testid={`rating-${biz.slug}`}>
              <Star className="h-3 w-3 fill-current" /> {biz.avg_rating} ({biz.review_count})
            </span>
          )}
          {biz.location && (
            <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
              <MapPin className="h-3 w-3" /> {biz.location}
            </span>
          )}
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-zinc-600">{biz.description || "—"}</p>
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-zinc-500">{biz.services_count || 0} services</span>
          <span className="font-medium text-emerald-600 transition group-hover:translate-x-1">Book →</span>
        </div>
      </div>
    </Link>
  );
}

function HowItWorks() {
  return (
    <section className="bg-gradient-to-b from-white via-emerald-50/30 to-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700">
            <Sparkles className="h-3 w-3" /> How it works
          </span>
          <h2 className="mt-4 font-playfair text-3xl font-semibold text-zinc-900 sm:text-4xl">
            From idea to booked in three taps
          </h2>
          <p className="mt-3 text-zinc-600">
            Whether you're a customer or a business owner, every action takes seconds.
          </p>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-2">
          <FeatureBlock
            icon={LayoutGrid}
            badge="Step 1"
            title="Browse local businesses"
            body="Search by category or location. Filter by what you actually need. No accounts required to look around."
            mockup={<MarketplaceMockup />}
          />
          <FeatureBlock
            icon={MousePointerClick}
            badge="Step 2"
            title="Pick a service & staff"
            body="Open a business profile, see services with photos and prices, and choose the staff member you'd like to see."
            mockup={<BookingMockup />}
            reverse
          />
          <FeatureBlock
            icon={CalendarDays}
            badge="Step 3"
            title="Lock in a time"
            body="Available slots appear in your timezone. Pick one, fill in your name and email, and you're confirmed."
            mockup={<CalendarMockup />}
          />
          <FeatureBlock
            icon={MailCheck}
            badge="For owners"
            title="Run your booking ops"
            body="Dashboard for services, availability, team, plan, and analytics. Magic-link invites for staff. Built for scale."
            mockup={<DashboardMockup />}
            reverse
          />
        </div>
      </div>
    </section>
  );
}

function FeatureBlock({ icon: Icon, badge, title, body, mockup, reverse }) {
  return (
    <div className={`grid items-center gap-6 rounded-3xl border border-zinc-200/70 bg-white p-6 shadow-sm sm:grid-cols-2 sm:p-8 ${reverse ? "sm:[&>*:first-child]:order-2" : ""}`}>
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
          <Icon className="h-3 w-3" /> {badge}
        </span>
        <h3 className="mt-3 font-playfair text-2xl font-semibold text-zinc-900">{title}</h3>
        <p className="mt-2 text-sm text-zinc-600">{body}</p>
      </div>
      <BrowserFrame>{mockup}</BrowserFrame>
    </div>
  );
}

function BrowserFrame({ children }) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 shadow-md">
      <div className="flex items-center gap-1.5 border-b border-zinc-200 bg-white px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
        <span className="ml-3 truncate rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-500">reservepro.app/…</span>
      </div>
      <div className="bg-white p-3 sm:p-4">{children}</div>
    </div>
  );
}

function MarketplaceMockup() {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 py-1.5">
        <Search className="h-3 w-3 text-zinc-400" />
        <span className="text-[10px] text-zinc-400">Search businesses…</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {HERO_TILES.slice(0, 4).map((t) => (
          <div key={t.alt} className="overflow-hidden rounded-md border border-zinc-200">
            <img src={t.src} alt="" loading="lazy" className="h-12 w-full object-cover" />
            <div className="px-2 py-1">
              <p className="truncate text-[10px] font-medium text-zinc-800">{t.title}</p>
              <p className="text-[9px] text-zinc-500">{t.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BookingMockup() {
  return (
    <div className="space-y-2">
      <img src="https://images.unsplash.com/photo-1560066984-138dadb4c035?w=600&q=70&auto=format&fit=crop" alt="" loading="lazy" className="h-20 w-full rounded-md object-cover" />
      <p className="font-playfair text-sm font-semibold text-zinc-900">Bloom Hair Studio</p>
      <div className="space-y-1.5">
        {[
          { name: "Signature Haircut", time: "45 min", price: "$65" },
          { name: "Hair Color", time: "90 min", price: "$150" },
        ].map((s) => (
          <div key={s.name} className="flex items-center justify-between rounded-md border border-zinc-200 px-2 py-1.5">
            <div>
              <p className="text-[10px] font-medium text-zinc-900">{s.name}</p>
              <p className="text-[9px] text-zinc-500">{s.time}</p>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700">{s.price}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-1.5">
        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-medium text-white">Any</span>
        <span className="rounded-full border border-zinc-300 px-2 py-0.5 text-[9px] text-zinc-700">Jane</span>
        <span className="rounded-full border border-zinc-300 px-2 py-0.5 text-[9px] text-zinc-700">Bob</span>
      </div>
    </div>
  );
}

function CalendarMockup() {
  return (
    <div className="space-y-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Pick a date</p>
      <div className="grid grid-cols-7 gap-1">
        {["S","M","T","W","T","F","S"].map((d, i) => (
          <span key={i} className="text-center text-[9px] text-zinc-400">{d}</span>
        ))}
        {Array.from({length: 21}).map((_, i) => (
          <span key={i} className={`grid h-5 place-items-center rounded text-[9px] ${i===10 ? "bg-emerald-600 text-white" : i<3 ? "text-zinc-300" : "text-zinc-700 hover:bg-zinc-100"}`}>
            {((i+15)%28)+1}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {["09:00","09:30","10:00","10:30","11:00","11:30"].map((t, i) => (
          <span key={t} className={`rounded border px-1.5 py-1 text-center text-[10px] font-medium ${i===2 ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-200 text-zinc-700"}`}>{t}</span>
        ))}
      </div>
    </div>
  );
}

function DashboardMockup() {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        {[{l:"Bookings",v:"42"},{l:"Revenue",v:"$2.4k"},{l:"Staff",v:"4"}].map((s) => (
          <div key={s.l} className="rounded-md border border-zinc-200 p-1.5">
            <p className="text-[9px] text-zinc-500">{s.l}</p>
            <p className="font-playfair text-sm font-semibold text-zinc-900">{s.v}</p>
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        {[
          { n: "Sarah K.", svc: "Haircut", t: "10:00", color: "bg-emerald-100 text-emerald-700" },
          { n: "Lina M.", svc: "Color", t: "11:30", color: "bg-amber-100 text-amber-700" },
          { n: "Alex P.", svc: "Manicure", t: "14:00", color: "bg-indigo-100 text-indigo-700" },
        ].map((b) => (
          <div key={b.n} className="flex items-center justify-between rounded-md border border-zinc-200 px-2 py-1.5">
            <div>
              <p className="text-[10px] font-medium text-zinc-900">{b.n}</p>
              <p className="text-[9px] text-zinc-500">{b.svc} · {b.t}</p>
            </div>
            <span className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${b.color}`}>confirmed</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Footer({ settings }) {
  return (
    <footer className="border-t border-zinc-200/70 bg-zinc-50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-sm text-zinc-500">{settings?.footer_text || `© ${new Date().getFullYear()} ${settings?.brand_name || "ReservePro"}. All rights reserved.`}</p>
          <div className="flex gap-6 text-sm text-zinc-500">
            <Link to="/for-business" className="hover:text-emerald-600">For business</Link>
            <Link to="/login" className="hover:text-emerald-600">Log in</Link>
            <Link to="/register" className="hover:text-emerald-600">Sign up</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
