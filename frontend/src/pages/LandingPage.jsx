import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Calendar, Clock, Users, CheckCircle, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function LandingPage() {
  const navigate = useNavigate();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    slug: "",
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
      ...(name === 'name' ? { slug: value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') } : {})
    }));
  };

  const handleCreateHost = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.slug) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);
    try {
      const response = await axios.post(`${API}/hosts`, formData);
      toast.success("Your booking page is ready!");
      setIsDialogOpen(false);
      navigate(`/dashboard/${response.data.id}`);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create booking page");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white relative noise-bg">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-600 rounded-md flex items-center justify-center">
              <Calendar className="w-5 h-5 text-white" />
            </div>
            <span className="font-manrope font-bold text-xl text-zinc-900 tracking-tight">Calendly</span>
          </div>
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              className="text-zinc-600 hover:text-zinc-900"
              onClick={() => navigate('/dashboard')}
              data-testid="nav-dashboard-btn"
            >
              Dashboard
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button 
                  className="bg-zinc-900 hover:bg-zinc-800 text-white btn-hover"
                  data-testid="nav-get-started-btn"
                >
                  Get Started
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md" aria-describedby="create-host-description">
                <DialogHeader>
                  <DialogTitle className="font-manrope text-xl">Create Your Booking Page</DialogTitle>
                  <p id="create-host-description" className="text-sm text-zinc-500">Enter your details to create a personalized booking page.</p>
                </DialogHeader>
                <form onSubmit={handleCreateHost} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Your Name</Label>
                    <Input
                      id="name"
                      name="name"
                      placeholder="John Smith"
                      value={formData.name}
                      onChange={handleInputChange}
                      className="input-focus"
                      data-testid="create-host-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="john@example.com"
                      value={formData.email}
                      onChange={handleInputChange}
                      className="input-focus"
                      data-testid="create-host-email-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="slug">Your Booking URL</Label>
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 text-sm">/book/</span>
                      <Input
                        id="slug"
                        name="slug"
                        placeholder="john-smith"
                        value={formData.slug}
                        onChange={handleInputChange}
                        className="input-focus"
                        data-testid="create-host-slug-input"
                      />
                    </div>
                  </div>
                  <Button 
                    type="submit" 
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white btn-hover"
                    disabled={isLoading}
                    data-testid="create-host-submit-btn"
                  >
                    {isLoading ? "Creating..." : "Create Booking Page"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Content */}
            <div className="lg:col-span-6 stagger-children">
              <p className="text-emerald-600 font-manrope font-semibold text-sm tracking-wide uppercase mb-4">
                Scheduling Made Simple
              </p>
              <h1 className="font-playfair text-5xl sm:text-6xl lg:text-7xl text-zinc-900 leading-tight mb-6">
                Book meetings without the back-and-forth
              </h1>
              <p className="text-zinc-600 text-lg mb-8 max-w-lg">
                Share your availability, let others pick a time that works, and get instant confirmations. No more email tennis.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button 
                      size="lg" 
                      className="bg-emerald-600 hover:bg-emerald-700 text-white btn-hover text-lg px-8"
                      data-testid="hero-get-started-btn"
                    >
                      Create Your Page
                      <ArrowRight className="ml-2 w-5 h-5" />
                    </Button>
                  </DialogTrigger>
                </Dialog>
                <Button 
                  size="lg" 
                  variant="outline" 
                  className="border-zinc-300 text-zinc-700 hover:bg-zinc-50 btn-hover text-lg px-8"
                  onClick={() => navigate('/dashboard')}
                  data-testid="hero-view-demo-btn"
                >
                  View Dashboard
                </Button>
              </div>
            </div>

            {/* Right Visual */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl emerald-glow">
                <img 
                  src="https://images.unsplash.com/photo-1718220216044-006f43e3a9b1?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzd8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtaW5pbWFsaXN0JTIwb2ZmaWNlJTIwd29ya3NwYWNlfGVufDB8fHx8MTc2NjUzNDE0NHww&ixlib=rb-4.1.0&q=85"
                  alt="Modern workspace"
                  className="w-full h-auto"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white/20 to-transparent" />
              </div>
              {/* Floating Card */}
              <div className="absolute -bottom-6 -left-6 bg-white rounded-xl shadow-lg p-4 border border-zinc-100 animate-fade-in-up" style={{ animationDelay: '0.5s' }}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center">
                    <CheckCircle className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-manrope font-semibold text-zinc-900">Meeting Confirmed</p>
                    <p className="text-sm text-zinc-500">Tomorrow at 2:00 PM</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 px-6 bg-zinc-50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16 stagger-children">
            <p className="text-emerald-600 font-manrope font-semibold text-sm tracking-wide uppercase mb-4">
              Features
            </p>
            <h2 className="font-playfair text-4xl sm:text-5xl text-zinc-900 mb-4">
              Everything you need
            </h2>
            <p className="text-zinc-600 text-lg max-w-2xl mx-auto">
              Powerful scheduling tools that make booking meetings effortless for everyone.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Feature 1 - Large */}
            <div className="md:col-span-8 bg-white rounded-2xl p-8 border border-zinc-200 card-hover">
              <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center mb-6">
                <Calendar className="w-6 h-6 text-emerald-600" />
              </div>
              <h3 className="font-manrope font-bold text-2xl text-zinc-900 mb-3 tracking-tight">
                Flexible Scheduling
              </h3>
              <p className="text-zinc-600 text-lg">
                Set your availability with recurring patterns. Offer 15, 30, or 60-minute meeting options and let guests choose what works best.
              </p>
            </div>

            {/* Feature 2 - Small */}
            <div className="md:col-span-4 bg-white rounded-2xl p-8 border border-zinc-200 card-hover">
              <div className="w-12 h-12 bg-zinc-900 rounded-xl flex items-center justify-center mb-6">
                <Clock className="w-6 h-6 text-white" />
              </div>
              <h3 className="font-manrope font-bold text-xl text-zinc-900 mb-3 tracking-tight">
                Multiple Durations
              </h3>
              <p className="text-zinc-600">
                15, 30, or 60-minute meetings — your choice.
              </p>
            </div>

            {/* Feature 3 - Small */}
            <div className="md:col-span-4 bg-white rounded-2xl p-8 border border-zinc-200 card-hover">
              <div className="w-12 h-12 bg-zinc-900 rounded-xl flex items-center justify-center mb-6">
                <Users className="w-6 h-6 text-white" />
              </div>
              <h3 className="font-manrope font-bold text-xl text-zinc-900 mb-3 tracking-tight">
                Multi-User
              </h3>
              <p className="text-zinc-600">
                Each host gets their own unique booking page.
              </p>
            </div>

            {/* Feature 4 - Large */}
            <div className="md:col-span-8 bg-zinc-900 rounded-2xl p-8 text-white card-hover">
              <div className="w-12 h-12 bg-emerald-600 rounded-xl flex items-center justify-center mb-6">
                <CheckCircle className="w-6 h-6 text-white" />
              </div>
              <h3 className="font-manrope font-bold text-2xl mb-3 tracking-tight">
                Instant Confirmations
              </h3>
              <p className="text-zinc-400 text-lg">
                Both you and your guests receive instant email confirmations when a meeting is booked. No more wondering if it went through.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto text-center stagger-children">
          <h2 className="font-playfair text-4xl sm:text-5xl text-zinc-900 mb-6">
            Ready to simplify scheduling?
          </h2>
          <p className="text-zinc-600 text-lg mb-8">
            Create your booking page in seconds and start accepting meetings today.
          </p>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button 
                size="lg" 
                className="bg-emerald-600 hover:bg-emerald-700 text-white btn-hover text-lg px-8"
                data-testid="cta-get-started-btn"
              >
                Get Started Free
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </DialogTrigger>
          </Dialog>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-zinc-200">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-emerald-600 rounded flex items-center justify-center">
              <Calendar className="w-4 h-4 text-white" />
            </div>
            <span className="font-manrope font-semibold text-zinc-900">Calendly</span>
          </div>
          <p className="text-zinc-500 text-sm">
            © 2024 Calendly Clone. Built with elegance.
          </p>
        </div>
      </footer>
    </div>
  );
}
