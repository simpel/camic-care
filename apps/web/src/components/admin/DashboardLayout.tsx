import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AdminNav } from './AdminNav'

interface DashboardLayoutProps {
  children: ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <SidebarProvider>
      <AdminNav />
      <SidebarInset>
        <header className='flex h-14 shrink-0 items-center gap-2 border-b px-4'>
          <SidebarTrigger className='-ml-1' />
          <Separator orientation='vertical' className='h-4' />
          <div className='flex flex-1 items-center justify-end gap-2'>
            <form method='post' action='/api/auth/sign-out'>
              <Button type='submit' variant='outline' size='sm'>
                Logout
              </Button>
            </form>
          </div>
        </header>
        <div className='flex-1 overflow-auto p-6'>{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
