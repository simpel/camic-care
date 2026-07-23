"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  GraduationCap,
  Tag,
  Users,
  Settings,
} from "lucide-react";
import {
  AppSidebar,
  type AppSidebarNavItem,
  type AppSidebarUser,
} from "@repo/ui/components/app-sidebar";
import { authClient } from "@/lib/auth-client";

export function AdminSidebar({ user }: { user: AppSidebarUser }) {
  const router = useRouter();
  const pathname = usePathname();

  async function handleLogout() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }

  const navItems: AppSidebarNavItem[] = [
    // Content Management
    {
      title: "Techniques",
      url: "/admin/techniques",
      icon: BookOpen,
      isActive: pathname.startsWith("/admin/techniques"),
    },
    {
      title: "Schools",
      url: "/admin/schools",
      icon: GraduationCap,
      isActive: pathname.startsWith("/admin/schools"),
    },
    {
      title: "Categories",
      url: "/admin/categories",
      icon: Tag,
      isActive: pathname.startsWith("/admin/categories"),
    },
    // User & Account Management
    {
      title: "Users",
      url: "/admin/users",
      icon: Users,
      isActive: pathname.startsWith("/admin/users"),
    },
    // Analytics & Monitoring
    {
      title: "Analytics",
      url: "/admin/statistics",
      icon: BarChart3,
      isActive: pathname.startsWith("/admin/statistics"),
    },
  ];

  return <AppSidebar user={user} onLogout={handleLogout} navItems={navItems} />;
}
