import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { CalendarCheck2, LogOut, LayoutDashboard, ShoppingBag, User2, ShieldCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-zinc-200/70 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2 group" data-testid="nav-home">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm transition-transform group-hover:scale-105">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
          <span className="font-playfair text-xl font-semibold tracking-tight text-zinc-900">
            ReservePro
          </span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          <Link to="/" className="text-sm font-medium text-zinc-600 hover:text-emerald-600 transition" data-testid="nav-marketplace">
            Marketplace
          </Link>
          <Link to="/for-business" className="text-sm font-medium text-zinc-600 hover:text-emerald-600 transition" data-testid="nav-for-business">
            For Business
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2 px-2 sm:px-3" data-testid="user-menu-trigger">
                  {user.picture ? (
                    <img src={user.picture} alt="" className="h-7 w-7 rounded-full object-cover" />
                  ) : (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-emerald-700 font-semibold text-xs">
                      {user.name?.[0]?.toUpperCase() || "U"}
                    </span>
                  )}
                  <span className="hidden text-sm sm:inline">{user.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => navigate("/")} className="md:hidden">
                  <ShoppingBag className="mr-2 h-4 w-4" /> Marketplace
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/for-business")} className="md:hidden">
                  <User2 className="mr-2 h-4 w-4" /> For business
                </DropdownMenuItem>
                {(user.role === "admin" || user.role === "super_admin") && (
                  <DropdownMenuItem onClick={() => navigate("/admin")} data-testid="menu-admin">
                    <ShieldCheck className="mr-2 h-4 w-4" /> Admin Console
                  </DropdownMenuItem>
                )}
                {user.role === "owner" || user.memberships?.length > 0 ? (
                  <DropdownMenuItem onClick={() => navigate("/dashboard")} data-testid="menu-dashboard">
                    <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => navigate("/my-bookings")} data-testid="menu-my-bookings">
                    <ShoppingBag className="mr-2 h-4 w-4" /> My Bookings
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => navigate("/")}>
                  <User2 className="mr-2 h-4 w-4" /> Profile ({user.plan})
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onLogout} data-testid="menu-logout">
                  <LogOut className="mr-2 h-4 w-4" /> Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" onClick={() => navigate("/login")} className="px-2 text-sm sm:px-3" data-testid="nav-login">
                Log in
              </Button>
              <Button
                onClick={() => navigate("/register")}
                className="bg-emerald-600 hover:bg-emerald-700 px-3 text-sm sm:px-4"
                data-testid="nav-register"
              >
                Sign up
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
