import { NavLink } from "react-router-dom";
import { Settings, Play, BarChart2, ChevronLeft, Bot, Database } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { path: "/configuration", label: "Configuration", icon: Settings },
  { path: "/agent",         label: "Agent",          icon: Play },
  { path: "/reports",       label: "Reports",        icon: BarChart2 },
  { path: "/rag",           label: "Knowledge Base", icon: Database },
];

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  return (
    <aside
      className={cn(
        "sticky top-0 h-screen flex flex-col border-r shrink-0 transition-all duration-300",
        "bg-sidebar border-sidebar-border",
        isCollapsed ? "w-16" : "w-60",
      )}
    >
      {/* Logo */}
      <div
        className={cn(
          "h-16 flex items-center border-b border-sidebar-border",
          isCollapsed ? "justify-center px-0" : "justify-between px-4",
        )}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sidebar-foreground truncate">
                Banking Domain QE Agents
              </p>
              <p className="text-xs text-sidebar-accent-foreground truncate">
                Payments
              </p>
            </div>
          </div>
        )}

        {isCollapsed && (
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Bot className="w-4 h-4 text-white" />
          </div>
        )}

        <button
          onClick={onToggle}
          className={cn(
            "p-1 rounded-md text-sidebar-accent-foreground hover:text-sidebar-foreground",
            "hover:bg-sidebar-accent transition-colors cursor-pointer",
            isCollapsed ? "hidden" : "flex",
          )}
          aria-label="Collapse sidebar"
        >
          <ChevronLeft
            className={cn("w-4 h-4 transition-transform", isCollapsed && "rotate-180")}
          />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
        {navItems.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium",
                "transition-all duration-150",
                isCollapsed && "justify-center",
                isActive
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                  : "text-sidebar-accent-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent",
              )
            }
            title={isCollapsed ? label : undefined}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      {isCollapsed && (
        <div className="p-2 border-t border-sidebar-border">
          <button
            onClick={onToggle}
            className="w-full flex items-center justify-center p-2 rounded-lg text-sidebar-accent-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors cursor-pointer"
            aria-label="Expand sidebar"
          >
            <ChevronLeft className="w-4 h-4 rotate-180" />
          </button>
        </div>
      )}
    </aside>
  );
}
