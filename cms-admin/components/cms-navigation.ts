import type { ComponentType } from "react";
import {
  BriefcaseBusiness,
  ContactRound,
  FileText,
  FolderKanban,
  GalleryHorizontalEnd,
  Image as ImageIcon,
  LayoutDashboard,
  Mail,
  Menu,
  Search,
  Settings,
  Star,
  Users,
} from "lucide-react";

type Icon = ComponentType<{ size?: number; strokeWidth?: number }>;

export const cmsNavigation: Array<{ icon: Icon; label: string; href: string; badge?: string }> = [
  { icon: LayoutDashboard, label: "Overview", href: "/" },
  { icon: FolderKanban, label: "Projects", href: "/projects" },
  { icon: FileText, label: "Pages", href: "/pages" },
  { icon: BriefcaseBusiness, label: "Experience", href: "/experience" },
  { icon: Star, label: "Skills", href: "/skills" },
  { icon: GalleryHorizontalEnd, label: "Testimonials", href: "/testimonials" },
  { icon: ContactRound, label: "Contact Final", href: "/contact-final" },
  { icon: ImageIcon, label: "Media", href: "/media" },
  { icon: Mail, label: "Messages", href: "/messages", badge: "3" },
  { icon: Menu, label: "Navigation", href: "/navigation" },
  { icon: Search, label: "SEO", href: "/seo" },
  { icon: Users, label: "Users", href: "/users" },
  { icon: Settings, label: "Settings", href: "/settings" },
];
