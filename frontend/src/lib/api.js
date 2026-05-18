import axios from "axios";

export const API_BASE = process.env.REACT_APP_BACKEND_URL;
export const API = `${API_BASE}/api`;

export const api = axios.create({
  baseURL: API,
  withCredentials: true,
});

// Attach token from localStorage too (fallback when 3rd-party cookies are blocked)
api.interceptors.request.use((config) => {
  const t = localStorage.getItem("rp_token");
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

export function formatErr(detail) {
  if (detail == null) return "Something went wrong";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail.map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e))).join(" ");
  if (typeof detail === "object" && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export function fileUrl(path) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  if (path.startsWith("/api/")) return `${API_BASE}${path}`;
  return `${API_BASE}/api/files/${path}`;
}

export function formatPrice(cents, currency = "USD") {
  if (cents == null) return "";
  if (cents === 0) return "Free";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

export function displayPrice(service) {
  if (!service) return "";
  if (service.price_visible === false) return "Price on request";
  return formatPrice(service.price_cents, service.currency);
}

// Curated Unsplash photos per business category (free, public CDN)
const CATEGORY_IMAGES = {
  "Beauty & Wellness": "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=800&q=70&auto=format&fit=crop",
  "Health & Medical": "https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=800&q=70&auto=format&fit=crop",
  "Fitness & Sports": "https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=800&q=70&auto=format&fit=crop",
  "Education & Tutoring": "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&q=70&auto=format&fit=crop",
  "Consulting & Coaching": "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=800&q=70&auto=format&fit=crop",
  "Home Services": "https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=800&q=70&auto=format&fit=crop",
  "Professional Services": "https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=800&q=70&auto=format&fit=crop",
  "Other": "https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&q=70&auto=format&fit=crop",
};

export function businessImage(biz) {
  if (biz?.photo_url) {
    if (biz.photo_url.startsWith("http")) return biz.photo_url;
    if (biz.photo_url.startsWith("/api/")) return `${API_BASE}${biz.photo_url}`;
    return `${API_BASE}/api/files/${biz.photo_url}`;
  }
  return CATEGORY_IMAGES[biz?.category] || CATEGORY_IMAGES["Other"];
}
