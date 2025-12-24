import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar as CalendarIcon, Clock, ArrowLeft, User, Mail, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { format, addDays, isBefore, startOfDay } from "date-fns";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function BookingPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [host, setHost] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [step, setStep] = useState(1); // 1: Select Date/Time, 2: Enter Details
  const [selectedDate, setSelectedDate] = useState(null);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [selectedDuration, setSelectedDuration] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    notes: ""
  });

  const fetchHost = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/hosts/slug/${slug}`);
      setHost(response.data);
      if (response.data.meeting_durations?.length > 0) {
        setSelectedDuration(response.data.meeting_durations[0]);
      }
    } catch (error) {
      toast.error("Host not found");
      navigate('/');
    } finally {
      setIsLoading(false);
    }
  }, [slug, navigate]);

  const fetchAvailableSlots = useCallback(async (date) => {
    if (!host) return;
    try {
      const dateStr = format(date, 'yyyy-MM-dd');
      const response = await axios.get(`${API}/hosts/${host.id}/available-slots?date=${dateStr}`);
      setAvailableSlots(response.data.available_slots || []);
    } catch (error) {
      toast.error("Failed to fetch available slots");
      setAvailableSlots([]);
    }
  }, [host]);

  useEffect(() => {
    fetchHost();
  }, [fetchHost]);

  useEffect(() => {
    if (selectedDate && host) {
      fetchAvailableSlots(selectedDate);
      setSelectedSlot(null);
    }
  }, [selectedDate, host, fetchAvailableSlots]);

  const isDateDisabled = (date) => {
    // Disable past dates
    if (isBefore(date, startOfDay(new Date()))) return true;
    
    // Disable dates more than 60 days in the future
    if (isBefore(addDays(new Date(), 60), date)) return true;
    
    // Check if host has availability for this day
    const dayOfWeek = date.getDay();
    const adjustedDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Convert to Monday=0 format
    const hasAvailability = host?.availability?.some(slot => slot.day_of_week === adjustedDay);
    
    return !hasAvailability;
  };

  const handleDateSelect = (date) => {
    setSelectedDate(date);
  };

  const handleSlotSelect = (slot) => {
    setSelectedSlot(slot);
  };

  const handleContinue = () => {
    if (!selectedDate || !selectedSlot || !selectedDuration) {
      toast.error("Please select a date, time, and duration");
      return;
    }
    setStep(2);
  };

  const handleBack = () => {
    setStep(1);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name || !formData.email) {
      toast.error("Please fill in your name and email");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await axios.post(`${API}/bookings`, {
        host_id: host.id,
        guest_name: formData.name,
        guest_email: formData.email,
        date: format(selectedDate, 'yyyy-MM-dd'),
        start_time: selectedSlot,
        duration: selectedDuration,
        notes: formData.notes
      });

      toast.success(`Email confirmation sent to ${formData.email}!`);
      navigate(`/confirmation/${response.data.id}`);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create booking");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter slots based on duration to ensure meeting fits in available window
  const getValidSlots = () => {
    if (!selectedDuration || availableSlots.length === 0) return [];
    
    return availableSlots.filter((slot, idx) => {
      const [h, m] = slot.split(':').map(Number);
      const slotMins = h * 60 + m;
      const endMins = slotMins + selectedDuration;
      
      // Check if there's enough consecutive availability
      const slotsNeeded = selectedDuration / 15;
      for (let i = 0; i < slotsNeeded; i++) {
        const checkMins = slotMins + (i * 15);
        const checkTime = `${String(Math.floor(checkMins / 60)).padStart(2, '0')}:${String(checkMins % 60).padStart(2, '0')}`;
        if (!availableSlots.includes(checkTime)) {
          return false;
        }
      }
      return true;
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="animate-pulse text-zinc-500">Loading...</div>
      </div>
    );
  }

  if (!host) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="text-center">
          <p className="text-zinc-600 mb-4">Host not found</p>
          <Button onClick={() => navigate('/')} variant="outline">Go Home</Button>
        </div>
      </div>
    );
  }

  const validSlots = getValidSlots();

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8 animate-fade-in">
          <div className="w-16 h-16 bg-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl font-bold text-white">
              {host.name.charAt(0).toUpperCase()}
            </span>
          </div>
          <h1 className="font-manrope font-bold text-2xl text-zinc-900 mb-1">{host.name}</h1>
          {host.bio && <p className="text-zinc-500">{host.bio}</p>}
        </div>

        {/* Step 1: Date & Time Selection */}
        {step === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in-up">
            {/* Calendar */}
            <Card>
              <CardHeader>
                <CardTitle className="font-manrope text-lg flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-emerald-600" />
                  Select a Date
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={handleDateSelect}
                  disabled={isDateDisabled}
                  className="rounded-md border"
                  data-testid="booking-calendar"
                />
              </CardContent>
            </Card>

            {/* Time Slots */}
            <Card>
              <CardHeader>
                <CardTitle className="font-manrope text-lg flex items-center gap-2">
                  <Clock className="w-5 h-5 text-emerald-600" />
                  Select Time & Duration
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Duration Selector */}
                <div className="space-y-2">
                  <Label>Meeting Duration</Label>
                  <Select 
                    value={selectedDuration?.toString()} 
                    onValueChange={(val) => {
                      setSelectedDuration(parseInt(val));
                      setSelectedSlot(null);
                    }}
                  >
                    <SelectTrigger data-testid="duration-select">
                      <SelectValue placeholder="Select duration" />
                    </SelectTrigger>
                    <SelectContent>
                      {host.meeting_durations?.map(d => (
                        <SelectItem key={d} value={d.toString()}>{d} minutes</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Time Slots */}
                {selectedDate ? (
                  validSlots.length > 0 ? (
                    <div className="space-y-2">
                      <Label>Available Times</Label>
                      <div className="grid grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                        {validSlots.map(slot => (
                          <button
                            key={slot}
                            onClick={() => handleSlotSelect(slot)}
                            className={`p-2 text-sm rounded-md border transition-all ${
                              selectedSlot === slot 
                                ? 'bg-emerald-600 text-white border-emerald-600' 
                                : 'bg-white border-zinc-200 hover:border-emerald-500 hover:bg-emerald-50'
                            }`}
                            data-testid={`time-slot-${slot.replace(':', '')}`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Clock className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
                      <p className="text-zinc-500">No available slots for this date</p>
                      <p className="text-sm text-zinc-400">Please select another date</p>
                    </div>
                  )
                ) : (
                  <div className="text-center py-8">
                    <CalendarIcon className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
                    <p className="text-zinc-500">Select a date to see available times</p>
                  </div>
                )}

                {selectedDate && selectedSlot && selectedDuration && (
                  <div className="pt-4 border-t border-zinc-100">
                    <div className="bg-emerald-50 rounded-lg p-4 mb-4">
                      <p className="text-sm text-emerald-800">
                        <span className="font-medium">{format(selectedDate, 'EEEE, MMMM d, yyyy')}</span>
                        <br />
                        {selectedSlot} ({selectedDuration} minutes)
                      </p>
                    </div>
                    <Button 
                      onClick={handleContinue} 
                      className="w-full bg-emerald-600 hover:bg-emerald-700"
                      data-testid="continue-btn"
                    >
                      Continue
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Step 2: Guest Details */}
        {step === 2 && (
          <Card className="max-w-lg mx-auto animate-slide-in-right">
            <CardHeader>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleBack}
                className="w-fit -ml-2 mb-2"
                data-testid="back-btn"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Back
              </Button>
              <CardTitle className="font-manrope text-xl">Enter Your Details</CardTitle>
              <div className="bg-zinc-50 rounded-lg p-3 mt-2">
                <p className="text-sm text-zinc-600">
                  <span className="font-medium">{format(selectedDate, 'EEEE, MMMM d, yyyy')}</span>
                  <br />
                  {selectedSlot} ({selectedDuration} minutes) with {host.name}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name" className="flex items-center gap-2">
                    <User className="w-4 h-4 text-zinc-500" />
                    Your Name
                  </Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="John Doe"
                    className="input-focus"
                    required
                    data-testid="guest-name-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-zinc-500" />
                    Email Address
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="john@example.com"
                    className="input-focus"
                    required
                    data-testid="guest-email-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes" className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-zinc-500" />
                    Additional Notes (Optional)
                  </Label>
                  <Textarea
                    id="notes"
                    value={formData.notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Anything you'd like the host to know..."
                    rows={3}
                    className="input-focus"
                    data-testid="guest-notes-input"
                  />
                </div>
                <Button 
                  type="submit" 
                  className="w-full bg-emerald-600 hover:bg-emerald-700 btn-hover"
                  disabled={isSubmitting}
                  data-testid="confirm-booking-btn"
                >
                  {isSubmitting ? "Scheduling..." : "Confirm Booking"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
