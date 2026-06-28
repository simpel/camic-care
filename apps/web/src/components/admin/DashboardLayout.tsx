import { type ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdminNav } from './AdminNav'

interface DashboardLayoutProps {
  children: ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' })
    window.location.href = '/admin'
  }

  return (
    <div className='flex h-screen bg-slate-50'>
      <AdminNav />
      <div className='flex-1 flex flex-col overflow-hidden'>
        <div className='bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between'>
          <h1 className='text-2xl font-bold text-slate-900'>Admin Dashboard</h1>
          <Button variant='outline' size='sm' onClick={handleLogout} className='flex items-center gap-2'>
            <LogOut className='h-4 w-4' />
            Logout
          </Button>
        </div>
        <div className='flex-1 overflow-auto'>
          <div className='p-6'>{children}</div>
        </div>
      </div>
    </div>
  )
}
