import { useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'

const schema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
})

type FormValues = z.infer<typeof schema>

export function OnboardingForm() {
  const [isPending, startTransition] = useTransition()

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '' },
  })

  const onSubmit = (data: FormValues) => {
    startTransition(async () => {
      try {
        const { error } = await authClient.updateUser({ name: data.name })
        if (error) {
          form.setError('root', { message: error.message ?? 'Failed to save name' })
        } else {
          window.location.href = '/admin/dashboard'
        }
      } catch (e) {
        form.setError('root', { message: e instanceof Error ? e.message : 'Something went wrong' })
      }
    })
  }

  return (
    <div className='flex items-center justify-center min-h-screen bg-slate-50'>
      <Card className='w-full max-w-md'>
        <CardHeader>
          <CardTitle>Welcome</CardTitle>
          <CardDescription>What should we call you?</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
              {form.formState.errors.root && (
                <div className='bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm'>
                  {form.formState.errors.root.message}
                </div>
              )}

              <FormField
                control={form.control}
                name='name'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Your name</FormLabel>
                    <FormControl>
                      <Input type='text' placeholder='Jane Smith' disabled={isPending} autoFocus {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type='submit' className='w-full' disabled={isPending}>
                {isPending ? 'Saving…' : 'Continue'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  )
}
