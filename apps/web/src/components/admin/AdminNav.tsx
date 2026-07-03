import { BarChart3, Settings, Activity, SlidersHorizontal, GraduationCap, Tag } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

const links = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: BarChart3 },
  { href: '/admin/tools', label: 'Tools', icon: Settings },
  { href: '/admin/schools', label: 'Schools', icon: GraduationCap },
  { href: '/admin/categories', label: 'Categories', icon: Tag },
  { href: '/admin/analytics', label: 'Analytics', icon: Activity },
  { href: '/admin/settings', label: 'Settings', icon: SlidersHorizontal },
]

export function AdminNav() {
  const currentPage = typeof window !== 'undefined' ? window.location.pathname : '/admin/dashboard'

  return (
    <Sidebar>
      <SidebarHeader className='px-4 py-4'>
        <span className='text-lg font-bold'>Therapy Admin</span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {links.map(({ href, label, icon: Icon }) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton render={<a href={href} />} isActive={currentPage === href}>
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
