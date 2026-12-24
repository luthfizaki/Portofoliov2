"use client";

import Link from "next/link";
import { cmsNavigation } from "./cms-navigation";
import { LogoutButton } from "./logout-button";

export function CmsWorkspaceNavigation({
  active,
  onNavigate,
}: {
  active: string;
  onNavigate?: (href: string) => boolean;
}) {
  return (
    <aside className="overview-sidebar" aria-label="CMS navigation">
      <Link className="overview-brand" href="/" onClick={(event) => {
        if (onNavigate && !onNavigate("/")) event.preventDefault();
      }}>
        <span className="overview-brand__mark">P</span>
        <span><strong>Portfolio V2 CMS</strong><small>Manage your portfolio</small></span>
      </Link>
      <nav className="overview-nav">
        {cmsNavigation.map(({ icon: IconComponent, label, href, badge }) => (
          <Link className={active === label ? "is-active" : ""} href={href} key={label} onClick={(event) => {
            if (onNavigate && !onNavigate(href)) event.preventDefault();
          }}>
            <IconComponent size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {badge && <em>{badge}</em>}
          </Link>
        ))}
      </nav>
      <div className="overview-storage-mini">
        <div><strong>Storage Used</strong><b>61%</b></div>
        <span><i /></span>
        <small>30.6 GB / 50 GB</small>
        <Link href="/media" onClick={(event) => {
          if (onNavigate && !onNavigate("/media")) event.preventDefault();
        }}>Manage Storage</Link>
      </div>
      <LogoutButton onNavigate={onNavigate ? () => onNavigate("/login") : undefined} />
    </aside>
  );
}
