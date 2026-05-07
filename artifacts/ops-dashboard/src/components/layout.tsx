import React from "react";
import { Link, useLocation } from "wouter";
import { Calendar, Users, Settings } from "lucide-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Schedule", icon: Calendar },
    { href: "/team", label: "Team", icon: Users },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="h-11 border-b border-border flex items-center px-5 sticky top-0 z-20 bg-background/80 backdrop-blur-md">
        {/* Logo */}
        <div className="flex items-center gap-2 mr-6">
          <div className="w-5 h-5 rounded bg-foreground/90 text-background flex items-center justify-center font-bold text-[9px] tracking-tight shrink-0">
            DS
          </div>
          <span className="font-semibold text-foreground text-sm tracking-tight">DutySync</span>
        </div>

        <div className="w-px h-4 bg-border/60 mr-5" />

        {/* Nav */}
        <nav className="flex items-center gap-0.5">
          {navItems.map((item) => {
            const active = location === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <div
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 cursor-pointer transition-all text-xs font-medium ${
                    active
                      ? "text-foreground bg-secondary"
                      : "text-muted-foreground/70 hover:text-foreground hover:bg-secondary/60"
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" strokeWidth={active ? 2 : 1.5} />
                  {item.label}
                </div>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 flex flex-col p-5 max-w-[1440px] mx-auto w-full">
        {children}
      </main>
    </div>
  );
}
