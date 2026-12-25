import type { ReactNode } from "react";
import { Bell, Eye, Search } from "lucide-react";
import type { SessionUser } from "../lib/api";
import { CmsWorkspaceNavigation } from "./cms-workspace-navigation";

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "LA";
}

export function CmsWorkspace({
  user,
  active,
  title,
  subtitle,
  children,
  headerAction,
  onNavigate,
}: {
  user: SessionUser;
  active: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  headerAction?: ReactNode;
  onNavigate?: (href: string) => boolean;
}) {
  const role = user.role.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <main className="overview-dashboard cms-workspace">
      <CmsWorkspaceNavigation active={active} onNavigate={onNavigate} />

      <section className="overview-main">
        <header className="overview-topbar">
          <div className="overview-heading">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          <label className="overview-search">
            <Search size={18} strokeWidth={1.8} />
            <input aria-label="Search CMS" placeholder="Search projects, pages, media..." />
            <kbd>⌘K</kbd>
          </label>
          <div className="overview-account">
            {headerAction}
            <button className="overview-icon-button" type="button" aria-label="Notifications" title="Notifications">
              <Bell size={18} strokeWidth={1.8} /><i />
            </button>
            <a className="overview-preview" href="http://localhost:3100" target="_blank" rel="noreferrer">
              <Eye size={19} strokeWidth={1.8} />Preview Website
            </a>
            <span className="overview-avatar">{initials(user.name)}</span>
            <span className="overview-user"><strong>{user.name}</strong><small>{role}</small></span>
          </div>
        </header>
        {children}
      </section>
    </main>
  );
}
