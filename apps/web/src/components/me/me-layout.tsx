import type { ReactNode } from 'react'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { MeNav } from './me-nav'

interface MeLayoutProps {
  children: ReactNode
  isAdmin?: boolean
  userName?: string
  userEmail?: string
}

export function MeLayout({ children, isAdmin, userName, userEmail }: MeLayoutProps) {
  return (
    <SidebarProvider>
      <MeNav isAdmin={isAdmin} userName={userName} userEmail={userEmail} />
      <SidebarInset>
        <header className='flex h-14 shrink-0 items-stretch border-b'>
          <div className='flex items-center border-r px-4'>
            <SidebarTrigger className='-ml-1' />
          </div>
        </header>
        <div className='flex-1 overflow-auto p-6'>{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
