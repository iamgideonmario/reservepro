import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { api, formatErr } from "@/lib/api";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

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
const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export default function Onboarding() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    description: "",
    category: "Other",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    location: "",
  });
  const [loading, setLoading] = useState(false);

  if (user && user.role !== "owner") {
    navigate("/");
    return null;
  }

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/me/business", form);
      await refreshUser();
      toast.success("Business profile created");
      navigate("/dashboard");
    } catch (err) {
      toast.error(formatErr(err.response?.data?.detail) || "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-zinc-200/70 bg-white p-8 shadow-sm">
          <h1 className="font-playfair text-3xl font-semibold text-zinc-900">Set up your business</h1>
          <p className="mt-1 text-sm text-zinc-600">You can change these later.</p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div>
              <Label htmlFor="biz-name">Business name *</Label>
              <Input
                id="biz-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Acme Salon"
                data-testid="onboarding-name"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="biz-desc">Short description</Label>
              <Textarea
                id="biz-desc"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What do you offer? Tell visitors what makes you great."
                rows={4}
                data-testid="onboarding-description"
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <Label>Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger className="mt-1" data-testid="onboarding-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Timezone</Label>
                <Select value={form.timezone} onValueChange={(v) => setForm({ ...form, timezone: v })}>
                  <SelectTrigger className="mt-1" data-testid="onboarding-timezone">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="biz-loc">Location (city)</Label>
              <Input
                id="biz-loc"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Brooklyn, NY"
                data-testid="onboarding-location"
                className="mt-1"
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full bg-emerald-600 hover:bg-emerald-700"
              data-testid="onboarding-submit"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create business"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
