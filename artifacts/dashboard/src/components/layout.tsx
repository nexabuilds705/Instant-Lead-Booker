import { Link, useLocation } from "wouter";
import { Activity, Phone, Users, Settings, Search, LayoutDashboard, ClipboardList, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGetSettings } from "@workspace/api-client-react";

const NAV_ITEMS = [
  { href: "/",        label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads",   label: "Pipeline",  icon: Users },
  { href: "/calls",   label: "Call Log",  icon: Phone },
  { href: "/onboard", label: "Onboarding", icon: ClipboardList },
  { href: "/settings",label: "Settings",  icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: settings } = useGetSettings();
  const needsOnboarding = settings && !settings.onboardingCompleted;

  return (
    <div className="flex min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <aside className="w-64 border-r border-sidebar-border bg-sidebar flex flex-col hidden md:flex fixed inset-y-0 z-20">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <div className="flex items-center gap-2 text-primary font-bold text-lg tracking-tight">
            <Activity className="w-5 h-5" />
            <span>AgentOps</span>
          </div>
        </div>
        
        <nav className="flex-1 overflow-y-auto py-6 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            const isOnboard = item.href === "/onboard";
            return (
              <Link key={item.href} href={item.href} className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200",
                isActive 
                  ? "bg-sidebar-accent text-sidebar-accent-foreground" 
                  : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
              )}>
                <item.icon className="w-4 h-4" />
                {item.label}
                {isOnboard && needsOnboarding && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-warning animate-pulse" />
                )}
              </Link>
            );
          })}
        </nav>
        
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs">
              {settings?.clientName ? settings.clientName.slice(0, 2).toUpperCase() : "AD"}
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-medium">{settings?.clientName ?? "Admin System"}</span>
              <span className="text-xs text-success flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-success"></span> Online
              </span>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 md:pl-64 flex flex-col min-h-screen">
        <header className="h-16 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10 flex items-center px-8">
          <div className="flex-1 flex items-center">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input 
                type="text" 
                placeholder="Search leads, calls..." 
                className="w-full bg-muted/30 border border-transparent rounded-md pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              />
            </div>
          </div>
          <div className="flex items-center gap-4">
             <div className="flex items-center gap-2">
               <span className="relative flex h-2 w-2">
                 <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                 <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
               </span>
               <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Live</span>
             </div>
          </div>
        </header>

        {/* Onboarding banner — shown until wizard is completed */}
        {needsOnboarding && location !== "/onboard" && (
          <div className="bg-warning/10 border-b border-warning/30 px-8 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-4 h-4 text-warning shrink-0" />
              <span className="text-sm text-warning font-medium">
                Complete your onboarding to activate the Lead Agent pipeline.
              </span>
            </div>
            <Link
              href="/onboard"
              className="text-xs font-mono uppercase tracking-widest bg-warning text-black px-4 py-1.5 hover:bg-warning/80 transition-colors"
            >
              Start Setup →
            </Link>
          </div>
        )}

        <div className="flex-1 p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
