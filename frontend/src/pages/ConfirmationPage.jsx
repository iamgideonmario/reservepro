import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle, Calendar, Clock, User, Mail, ArrowLeft, CalendarPlus } from "lucide-react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function ConfirmationPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState(null);
  const [host, setHost] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchBooking = useCallback(async () => {
    try {
      const bookingRes = await axios.get(`${API}/bookings/${bookingId}`);
      setBooking(bookingRes.data);
      
      const hostRes = await axios.get(`${API}/hosts/${bookingRes.data.host_id}`);
      setHost(hostRes.data);
    } catch (error) {
      console.error("Failed to fetch booking:", error);
    } finally {
      setIsLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  const getEndTime = () => {
    if (!booking) return "";
    const [h, m] = booking.start_time.split(':').map(Number);
    const endMins = h * 60 + m + booking.duration;
    return `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`;
  };

  const generateCalendarLink = () => {
    if (!booking || !host) return "";
    
    const startDate = new Date(`${booking.date}T${booking.start_time}:00`);
    const endDate = new Date(startDate.getTime() + booking.duration * 60000);
    
    const formatForGoogle = (date) => {
      return date.toISOString().replace(/-|:|\.\d+/g, '').slice(0, -1);
    };
    
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `Meeting with ${host.name}`,
      dates: `${formatForGoogle(startDate)}/${formatForGoogle(endDate)}`,
      details: booking.notes || `Scheduled meeting with ${host.name}`,
    });
    
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="animate-pulse text-zinc-500">Loading...</div>
      </div>
    );
  }

  if (!booking || !host) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="text-center">
          <p className="text-zinc-600 mb-4">Booking not found</p>
          <Button onClick={() => navigate('/')} variant="outline">Go Home</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 py-12 px-4">
      <div className="max-w-lg mx-auto">
        <Card className="animate-fade-in-up">
          <CardContent className="pt-8 text-center">
            {/* Success Icon */}
            <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-10 h-10 text-emerald-600" />
            </div>

            {/* Title */}
            <h1 className="font-manrope font-bold text-2xl text-zinc-900 mb-2">
              Booking Confirmed!
            </h1>
            <p className="text-zinc-500 mb-8">
              A confirmation email has been sent to your inbox.
            </p>

            {/* Booking Details */}
            <div className="bg-zinc-50 rounded-xl p-6 text-left space-y-4 mb-6">
              <div className="flex items-start gap-3">
                <Calendar className="w-5 h-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="text-sm text-zinc-500">Date</p>
                  <p className="font-medium text-zinc-900">{formatDate(booking.date)}</p>
                </div>
              </div>
              
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="text-sm text-zinc-500">Time</p>
                  <p className="font-medium text-zinc-900">
                    {booking.start_time} - {getEndTime()} ({booking.duration} minutes)
                  </p>
                </div>
              </div>
              
              <div className="flex items-start gap-3">
                <User className="w-5 h-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="text-sm text-zinc-500">Host</p>
                  <p className="font-medium text-zinc-900">{host.name}</p>
                </div>
              </div>
              
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="text-sm text-zinc-500">Your Email</p>
                  <p className="font-medium text-zinc-900">{booking.guest_email}</p>
                </div>
              </div>

              {booking.notes && (
                <div className="pt-3 border-t border-zinc-200">
                  <p className="text-sm text-zinc-500 mb-1">Notes</p>
                  <p className="text-zinc-700 italic">"{booking.notes}"</p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-3">
              <a 
                href={generateCalendarLink()} 
                target="_blank" 
                rel="noopener noreferrer"
                className="block"
              >
                <Button 
                  className="w-full bg-emerald-600 hover:bg-emerald-700 gap-2"
                  data-testid="add-to-calendar-btn"
                >
                  <CalendarPlus className="w-4 h-4" />
                  Add to Google Calendar
                </Button>
              </a>
              
              <Button 
                variant="outline" 
                className="w-full gap-2"
                onClick={() => navigate('/')}
                data-testid="back-home-btn"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Home
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Mock Email Notice */}
        <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-sm text-amber-800">
            <strong>Note:</strong> Email notifications are currently mocked. In production, both you and {host.name} would receive confirmation emails.
          </p>
        </div>
      </div>
    </div>
  );
}
