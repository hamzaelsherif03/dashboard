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
    <div className="min-h-screen bg-background flex flex-col text-sm">
      <header className="h-14 border-b border-border bg-card/50 flex items-center px-6 sticky top-0 z-10">
        <div className="flex items-center gap-2 mr-8">
          <div className="w-6 h-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
            DS
          </div>
          <span className="font-semibold text-foreground">DutySync</span>
        </div>
        <nav className="flex items-center gap-1">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <div
                className={`px-3 py-1.5 rounded-md flex items-center gap-2 cursor-pointer transition-colors ${
                  location === item.href
                    ? "bg-secondary text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </div>
            </Link>
          ))}
        </nav>
      </header>
      <main className="flex-1 flex flex-col p-6 max-w-[1600px] mx-auto w-full">
        {children}
      </main>
    </div>
  );
}