import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Calendar, Clock, Link2, Users, Plus, Trash2, Copy, ExternalLink, Mail } from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function Dashboard() {
  const { hostId } = useParams();
  const navigate = useNavigate();
  const [hosts, setHosts] = useState([]);
  const [selectedHost, setSelectedHost] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newHostData, setNewHostData] = useState({ name: "", email: "", slug: "" });
  const [availability, setAvailability] = useState({});

  const fetchHosts = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/hosts`);
      setHosts(response.data);
      return response.data;
    } catch (error) {
      toast.error("Failed to fetch hosts");
      return [];
    }
  }, []);

  const fetchHost = useCallback(async (id) => {
    try {
      const response = await axios.get(`${API}/hosts/${id}`);
      setSelectedHost(response.data);
      
      // Initialize availability state from host data
      const availMap = {};
      DAYS.forEach((_, idx) => {
        availMap[idx] = { enabled: false, start: "09:00", end: "17:00" };
      });
      response.data.availability?.forEach(slot => {
        availMap[slot.day_of_week] = {
          enabled: true,
          start: slot.start_time,
          end: slot.end_time
        };
      });
      setAvailability(availMap);
      
      return response.data;
    } catch (error) {
      toast.error("Failed to fetch host details");
      return null;
    }
  }, []);

  const fetchBookings = useCallback(async (id) => {
    try {
      const response = await axios.get(`${API}/bookings/host/${id}`);
      setBookings(response.data);
    } catch (error) {
      toast.error("Failed to fetch bookings");
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      const hostsData = await fetchHosts();
      
      if (hostId) {
        await fetchHost(hostId);
        await fetchBookings(hostId);
      } else if (hostsData.length > 0) {
        await fetchHost(hostsData[0].id);
        await fetchBookings(hostsData[0].id);
      }
      setIsLoading(false);
    };
    init();
  }, [hostId, fetchHosts, fetchHost, fetchBookings]);

  const handleSelectHost = async (id) => {
    navigate(`/dashboard/${id}`);
  };

  const handleCreateHost = async (e) => {
    e.preventDefault();
    if (!newHostData.name || !newHostData.email || !newHostData.slug) {
      toast.error("Please fill in all fields");
      return;
    }

    try {
      const response = await axios.post(`${API}/hosts`, newHostData);
      toast.success("Host created successfully!");
      setIsCreateDialogOpen(false);
      setNewHostData({ name: "", email: "", slug: "" });
      await fetchHosts();
      handleSelectHost(response.data.id);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create host");
    }
  };

  const handleSaveAvailability = async () => {
    if (!selectedHost) return;

    const availabilitySlots = [];
    Object.entries(availability).forEach(([dayStr, config]) => {
      if (config.enabled) {
        availabilitySlots.push({
          day_of_week: parseInt(dayStr),
          start_time: config.start,
          end_time: config.end
        });
      }
    });

    try {
      await axios.put(`${API}/hosts/${selectedHost.id}/availability`, {
        availability: availabilitySlots
      });
      toast.success("Availability saved!");
      await fetchHost(selectedHost.id);
    } catch (error) {
      toast.error("Failed to save availability");
    }
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      await axios.put(`${API}/bookings/${bookingId}/cancel`);
      toast.success("Booking cancelled");
      await fetchBookings(selectedHost.id);
    } catch (error) {
      toast.error("Failed to cancel booking");
    }
  };

  const copyBookingLink = () => {
    if (!selectedHost) return;
    const link = `${window.location.origin}/book/${selectedHost.slug}`;
    navigator.clipboard.writeText(link);
    toast.success("Booking link copied!");
  };

  const handleDeleteHost = async () => {
    if (!selectedHost) return;
    if (!window.confirm("Are you sure you want to delete this host?")) return;

    try {
      await axios.delete(`${API}/hosts/${selectedHost.id}`);
      toast.success("Host deleted");
      const hostsData = await fetchHosts();
      if (hostsData.length > 0) {
        handleSelectHost(hostsData[0].id);
      } else {
        setSelectedHost(null);
        navigate('/dashboard');
      }
    } catch (error) {
      toast.error("Failed to delete host");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-zinc-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div 
              className="flex items-center gap-2 cursor-pointer" 
              onClick={() => navigate('/')}
              data-testid="dashboard-logo"
            >
              <div className="w-8 h-8 bg-emerald-600 rounded-md flex items-center justify-center">
                <Calendar className="w-5 h-5 text-white" />
              </div>
              <span className="font-manrope font-bold text-xl text-zinc-900 tracking-tight">Calendly</span>
            </div>
            <span className="text-zinc-300">|</span>
            <span className="text-zinc-600 font-medium">Dashboard</span>
          </div>
          
          <div className="flex items-center gap-3">
            {selectedHost && (
              <Button 
                variant="outline" 
                size="sm" 
                onClick={copyBookingLink}
                className="gap-2"
                data-testid="copy-link-btn"
              >
                <Copy className="w-4 h-4" />
                Copy Link
              </Button>
            )}
            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-emerald-600 hover:bg-emerald-700 gap-2" data-testid="create-new-host-btn">
                  <Plus className="w-4 h-4" />
                  New Host
                </Button>
              </DialogTrigger>
              <DialogContent aria-describedby="new-host-description">
                <DialogHeader>
                  <DialogTitle className="font-manrope">Create New Host</DialogTitle>
                  <p id="new-host-description" className="text-sm text-zinc-500">Add a new host to manage bookings.</p>
                </DialogHeader>
                <form onSubmit={handleCreateHost} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label>Name</Label>
                    <Input
                      value={newHostData.name}
                      onChange={(e) => setNewHostData(prev => ({ 
                        ...prev, 
                        name: e.target.value,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
                      }))}
                      placeholder="John Smith"
                      data-testid="new-host-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={newHostData.email}
                      onChange={(e) => setNewHostData(prev => ({ ...prev, email: e.target.value }))}
                      placeholder="john@example.com"
                      data-testid="new-host-email-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>URL Slug</Label>
                    <Input
                      value={newHostData.slug}
                      onChange={(e) => setNewHostData(prev => ({ ...prev, slug: e.target.value }))}
                      placeholder="john-smith"
                      data-testid="new-host-slug-input"
                    />
                  </div>
                  <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" data-testid="submit-new-host-btn">
                    Create Host
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {/* Sidebar - Host List */}
          <div className="md:col-span-1">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="font-manrope text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-600" />
                  Hosts
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {hosts.length === 0 ? (
                  <p className="text-zinc-500 text-sm">No hosts yet. Create one to get started.</p>
                ) : (
                  hosts.map(host => (
                    <button
                      key={host.id}
                      onClick={() => handleSelectHost(host.id)}
                      className={`w-full text-left p-3 rounded-lg transition-all ${
                        selectedHost?.id === host.id 
                          ? 'bg-emerald-50 border border-emerald-200' 
                          : 'hover:bg-zinc-100 border border-transparent'
                      }`}
                      data-testid={`host-item-${host.slug}`}
                    >
                      <p className="font-medium text-zinc-900">{host.name}</p>
                      <p className="text-sm text-zinc-500">/book/{host.slug}</p>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Main Content */}
          <div className="md:col-span-3">
            {selectedHost ? (
              <Tabs defaultValue="availability" className="space-y-6">
                <div className="flex items-center justify-between">
                  <TabsList>
                    <TabsTrigger value="availability" data-testid="tab-availability">
                      <Clock className="w-4 h-4 mr-2" />
                      Availability
                    </TabsTrigger>
                    <TabsTrigger value="bookings" data-testid="tab-bookings">
                      <Calendar className="w-4 h-4 mr-2" />
                      Bookings
                    </TabsTrigger>
                    <TabsTrigger value="settings" data-testid="tab-settings">
                      Settings
                    </TabsTrigger>
                  </TabsList>
                  
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => window.open(`/book/${selectedHost.slug}`, '_blank')}
                    className="gap-2"
                    data-testid="view-booking-page-btn"
                  >
                    <ExternalLink className="w-4 h-4" />
                    View Page
                  </Button>
                </div>

                {/* Availability Tab */}
                <TabsContent value="availability">
                  <Card>
                    <CardHeader>
                      <CardTitle className="font-manrope">Set Your Availability</CardTitle>
                      <p className="text-sm text-zinc-500">Define when you're available for meetings</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {DAYS.map((day, idx) => (
                        <div key={day} className="flex items-center gap-4 py-3 border-b border-zinc-100 last:border-0">
                          <div className="w-28">
                            <Switch
                              checked={availability[idx]?.enabled || false}
                              onCheckedChange={(checked) => setAvailability(prev => ({
                                ...prev,
                                [idx]: { ...prev[idx], enabled: checked }
                              }))}
                              data-testid={`availability-switch-${idx}`}
                            />
                          </div>
                          <span className={`w-24 font-medium ${availability[idx]?.enabled ? 'text-zinc-900' : 'text-zinc-400'}`}>
                            {day}
                          </span>
                          {availability[idx]?.enabled && (
                            <div className="flex items-center gap-2">
                              <Select
                                value={availability[idx]?.start || "09:00"}
                                onValueChange={(val) => setAvailability(prev => ({
                                  ...prev,
                                  [idx]: { ...prev[idx], start: val }
                                }))}
                              >
                                <SelectTrigger className="w-24" data-testid={`start-time-${idx}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from({ length: 24 }, (_, i) => (
                                    <SelectItem key={i} value={`${i.toString().padStart(2, '0')}:00`}>
                                      {`${i.toString().padStart(2, '0')}:00`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <span className="text-zinc-500">to</span>
                              <Select
                                value={availability[idx]?.end || "17:00"}
                                onValueChange={(val) => setAvailability(prev => ({
                                  ...prev,
                                  [idx]: { ...prev[idx], end: val }
                                }))}
                              >
                                <SelectTrigger className="w-24" data-testid={`end-time-${idx}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from({ length: 24 }, (_, i) => (
                                    <SelectItem key={i} value={`${i.toString().padStart(2, '0')}:00`}>
                                      {`${i.toString().padStart(2, '0')}:00`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                      ))}
                      <Button 
                        onClick={handleSaveAvailability} 
                        className="bg-emerald-600 hover:bg-emerald-700 mt-4"
                        data-testid="save-availability-btn"
                      >
                        Save Availability
                      </Button>
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* Bookings Tab */}
                <TabsContent value="bookings">
                  <Card>
                    <CardHeader>
                      <CardTitle className="font-manrope">Your Bookings</CardTitle>
                      <p className="text-sm text-zinc-500">Manage upcoming and past meetings</p>
                    </CardHeader>
                    <CardContent>
                      {bookings.length === 0 ? (
                        <div className="text-center py-12">
                          <Calendar className="w-12 h-12 text-zinc-300 mx-auto mb-4" />
                          <p className="text-zinc-500">No bookings yet</p>
                          <p className="text-sm text-zinc-400">Share your booking link to start receiving appointments</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {bookings.map(booking => (
                            <div 
                              key={booking.id} 
                              className={`p-4 rounded-lg border ${booking.status === 'cancelled' ? 'bg-zinc-50 border-zinc-200' : 'bg-white border-zinc-200'}`}
                              data-testid={`booking-item-${booking.id}`}
                            >
                              <div className="flex items-start justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-1">
                                    <p className="font-medium text-zinc-900">{booking.guest_name}</p>
                                    <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'}>
                                      {booking.status}
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-zinc-500 flex items-center gap-1">
                                    <Mail className="w-3 h-3" />
                                    {booking.guest_email}
                                  </p>
                                  <p className="text-sm text-zinc-600 mt-2">
                                    <span className="font-medium">{booking.date}</span> at {booking.start_time} ({booking.duration} min)
                                  </p>
                                  {booking.notes && (
                                    <p className="text-sm text-zinc-500 mt-1 italic">"{booking.notes}"</p>
                                  )}
                                </div>
                                {booking.status === 'confirmed' && (
                                  <Button 
                                    variant="ghost" 
                                    size="sm" 
                                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                    onClick={() => handleCancelBooking(booking.id)}
                                    data-testid={`cancel-booking-${booking.id}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* Settings Tab */}
                <TabsContent value="settings">
                  <Card>
                    <CardHeader>
                      <CardTitle className="font-manrope">Host Settings</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="space-y-4">
                        <div>
                          <Label className="text-zinc-600">Booking URL</Label>
                          <div className="flex items-center gap-2 mt-1">
                            <code className="flex-1 px-3 py-2 bg-zinc-100 rounded text-sm">
                              {window.location.origin}/book/{selectedHost.slug}
                            </code>
                            <Button variant="outline" size="sm" onClick={copyBookingLink} data-testid="settings-copy-link">
                              <Copy className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div>
                          <Label className="text-zinc-600">Meeting Durations</Label>
                          <div className="flex gap-2 mt-1">
                            {selectedHost.meeting_durations?.map(d => (
                              <Badge key={d} variant="outline">{d} min</Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                      
                      <div className="pt-6 border-t border-zinc-200">
                        <h4 className="font-medium text-red-600 mb-2">Danger Zone</h4>
                        <Button 
                          variant="outline" 
                          className="text-red-600 border-red-200 hover:bg-red-50"
                          onClick={handleDeleteHost}
                          data-testid="delete-host-btn"
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Delete Host
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <Users className="w-12 h-12 text-zinc-300 mx-auto mb-4" />
                  <p className="text-zinc-500">Select a host or create a new one to get started</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
