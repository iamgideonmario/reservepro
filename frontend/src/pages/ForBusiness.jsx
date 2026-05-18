import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { CalendarCheck2, BarChart3, ShieldCheck, Sparkles, ArrowRight, Crown, Check } from "lucide-react";

export default function ForBusiness() {
  return (
    <div className="min-h-screen bg-white">
      <Navbar />

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-zinc-200/70 bg-gradient-to-b from-emerald-50/70 to-white">
        <div className="absolute -top-40 -left-12 -z-10 h-[480px] w-[480px] rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="absolute -bottom-32 right-10 -z-10 h-[420px] w-[420px] rounded-full bg-teal-200/30 blur-3xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700">
              <Sparkles className="h-3 w-3" /> For business owners
            </span>
            <h1 className="mt-5 font-playfair text-4xl font-semibold leading-tight text-zinc-900 sm:text-5xl lg:text-6xl">
              Take bookings.
              <br />
              <span className="text-emerald-600">Skip the back-and-forth.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base text-zinc-600 sm:text-lg">
              Set up your business profile in minutes. Share one link. Customers pick a service and time — you stay focused on the work.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/register?role=owner">
                <Button size="lg" className="h-12 w-full px-6 bg-emerald-600 hover:bg-emerald-700 sm:w-auto" data-testid="for-business-cta">
                  Start free <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/login">
                <Button size="lg" variant="outline" className="h-12 w-full px-6 border-zinc-300 sm:w-auto">Log in</Button>
              </Link>
            </div>
            <p className="mt-3 text-xs text-zinc-500">No credit card required · Upgrade any time</p>
          </div>
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-emerald-200/40 to-teal-100/30 blur-2xl" />
            <img
              src="https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=1000&q=70&auto=format&fit=crop"
              alt="Business owner taking bookings"
              loading="lazy"
              className="relative h-[320px] w-full rounded-3xl border border-zinc-200/70 object-cover shadow-md sm:h-[420px]"
            />
            <div className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-zinc-200 bg-white p-3 shadow-md sm:block">
              <p className="text-[10px] uppercase tracking-wide text-zinc-500">This week</p>
              <p className="font-playfair text-2xl font-bold text-emerald-700">+18 bookings</p>
              <p className="text-xs text-zinc-500">vs last week +24%</p>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {[
            { icon: CalendarCheck2, t: "One booking link", d: "Share /b/your-business everywhere. Embed in IG bio, email signature, anywhere." },
            { icon: BarChart3, t: "Smart analytics", d: "See bookings, revenue, and busy days at a glance. Upgrade for deeper insights." },
            { icon: ShieldCheck, t: "Zero conflicts", d: "Buffer times, weekly availability, and live slot checks prevent double-booking." },
          ].map((f) => (
            <div key={f.t} className="rounded-3xl border border-zinc-200/70 bg-white p-7">
              <div className="inline-grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-5 font-playfair text-xl font-semibold">{f.t}</h3>
              <p className="mt-2 text-sm text-zinc-600">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PRICING */}
      <section className="border-y border-zinc-200/70 bg-zinc-50">
        <div className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
          <h2 className="text-center font-playfair text-3xl font-semibold sm:text-4xl">Simple pricing</h2>
          <p className="mt-2 text-center text-zinc-600">Start free. Upgrade when you outgrow it.</p>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Tier
              name="Free"
              price="$0"
              tagline="Everything you need to launch"
              features={[
                "Up to 10 services",
                "Up to 10 bookings / month",
                "Marketplace listing",
                "Cancel & reschedule links",
                "Mock email confirmations",
              ]}
              cta={<Link to="/register?role=owner"><Button variant="outline" className="w-full" data-testid="pricing-free-cta">Start free</Button></Link>}
            />
            <Tier
              accent
              name="Paid"
              price="$29 /mo"
              tagline="Built for growing brands"
              features={[
                "Unlimited services & bookings",
                "Buffer time between bookings",
                "Advanced analytics dashboard",
                "Custom branding (remove badge)",
                "Multi-staff (coming soon)",
                "Integrations: Calendar, Zoom",
              ]}
              cta={
                <Link to="/register?role=owner">
                  <Button className="w-full bg-amber-500 hover:bg-amber-600 text-white" data-testid="pricing-paid-cta">
                    <Crown className="mr-1 h-4 w-4" /> Get Paid
                  </Button>
                </Link>
              }
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <h2 className="font-playfair text-3xl font-semibold">Ready in 5 minutes</h2>
        <p className="mt-3 text-zinc-600">Create your account, add services, share your link.</p>
        <Link to="/register?role=owner">
          <Button size="lg" className="mt-6 h-12 px-8 bg-emerald-600 hover:bg-emerald-700">
            Create my business
          </Button>
        </Link>
      </section>
    </div>
  );
}

function Tier({ name, price, tagline, features, cta, accent }) {
  return (
    <div className={`rounded-3xl border p-8 ${accent ? "border-amber-300 bg-gradient-to-br from-amber-50 to-white" : "border-zinc-200/70 bg-white"}`}>
      <h3 className="font-playfair text-2xl font-semibold">{name}</h3>
      <p className="text-sm text-zinc-500">{tagline}</p>
      <p className="mt-4 font-playfair text-4xl font-bold">{price}</p>
      <ul className="mt-6 space-y-2.5">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-sm">
            <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
            <span className="text-zinc-700">{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-8">{cta}</div>
    </div>
  );
}
