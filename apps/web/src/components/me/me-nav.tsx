import { History, ChevronUp, User, ShieldCheck, LogOut } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface MeNavProps {
  isAdmin?: boolean
  userName?: string
  userEmail?: string
}

const links = [
  { href: '/me/history', label: 'History', icon: History },
]

export function MeNav({ isAdmin, userName, userEmail }: MeNavProps) {
  const currentPage = typeof window !== 'undefined' ? window.location.pathname : '/me/history'

  const handleSignOut = async () => {
    await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include' })
    window.location.href = '/login'
  }

  return (
    <Sidebar>
      <SidebarHeader className='px-4 py-4'>
        <span className='text-sm font-semibold text-muted-foreground tracking-wide uppercase'>Therapy</span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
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
      <SidebarFooter className='px-2 pb-4'>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
              >
                <User className='size-4 shrink-0' />
                <div className='flex flex-col items-start min-w-0 flex-1 text-left'>
                  <span className='text-sm font-medium truncate w-full leading-tight'>{userName ?? 'Account'}</span>
                  {userEmail && (
                    <span className='text-xs text-muted-foreground truncate w-full leading-tight'>{userEmail}</span>
                  )}
                </div>
                <ChevronUp className='ml-auto size-4 shrink-0' />
              </DropdownMenuTrigger>
              <DropdownMenuContent side='top' align='start' className='w-56'>
                <DropdownMenuItem onClick={() => { window.location.href = '/me/history' }}>
                  <History />
                  History
                </DropdownMenuItem>
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => { window.location.href = '/admin/dashboard' }}>
                      <ShieldCheck />
                      Admin
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
