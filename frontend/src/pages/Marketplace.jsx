import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, fileUrl } from "@/lib/api";
import { Search, MapPin, Sparkles, ArrowRight, ShieldCheck, Zap } from "lucide-react";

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
    api
      .get("/marketplace/businesses", { params })
      .then((r) => setBusinesses(r.data))
      .finally(() => setLoading(false));
  }, [selectedCategory, search]);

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

            <div className="relative">
              <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-emerald-200/40 to-teal-100/30 blur-2xl" />
              <div className="relative grid grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="rounded-2xl border border-zinc-200/70 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                    <div className="h-24 rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100" />
                    <div className="mt-3 h-3 w-3/4 rounded-full bg-zinc-200" />
                    <div className="mt-2 h-2 w-1/2 rounded-full bg-zinc-100" />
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
      className="group block overflow-hidden rounded-2xl border border-zinc-200/70 bg-white shadow-sm transition hover:-translate-y-1 hover:border-emerald-200 hover:shadow-lg"
      data-testid={`business-card-${biz.slug}`}
    >
      <div className="relative h-40 overflow-hidden bg-gradient-to-br from-emerald-100 to-teal-100">
        {biz.photo_url ? (
          <img src={fileUrl(biz.photo_url)} alt={biz.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="font-playfair text-4xl text-emerald-600/70">{biz.name?.[0] || "?"}</span>
          </div>
        )}
        <div className="absolute right-3 top-3">
          <Badge className="bg-white/95 text-zinc-700 hover:bg-white shadow-sm">{biz.category}</Badge>
        </div>
      </div>
      <div className="p-5">
        <h3 className="font-playfair text-xl font-semibold text-zinc-900 group-hover:text-emerald-700">{biz.name}</h3>
        {biz.location && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-zinc-500">
            <MapPin className="h-3 w-3" /> {biz.location}
          </p>
        )}
        <p className="mt-2 line-clamp-2 text-sm text-zinc-600">{biz.description || "—"}</p>
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-zinc-500">{biz.services_count || 0} services</span>
          <span className="font-medium text-emerald-600 transition group-hover:translate-x-1">Book →</span>
        </div>
      </div>
    </Link>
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
