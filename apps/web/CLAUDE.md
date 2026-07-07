# Web

Astro + React + shadcn. Landing page + admin dashboard.

## Design system

See `/.design-system.md` — brand, typography (Bitter heading / Raleway body), color tokens, spacing, component conventions.

## UI rules

- Tables: use `src/components/ui/data-table.tsx`
- Never modify files in `src/components/ui/` (vendored shadcn) — create wrapper components instead
- Primary buttons carry a lucide-react icon; all other buttons have no decorative icon
- Slot-based component APIs preferred over flat prop-heavy components

## Admin list pages

```tsx
<div className="space-y-4">
  <div className="flex items-center justify-between">
    <h1 className="text-3xl font-heading">Page Title</h1>
    <Button><Plus className="h-4 w-4" />Add Item</Button>
  </div>
  <div className="overflow-x-auto">
    <Table>…</Table>
  </div>
</div>
```

- No card wrapper around tables
- `h1` + primary action in one flex row (`justify-between`)
- Table in `overflow-x-auto`; never page-level scroll

## Save-on-blur (admin forms)

No Save buttons — auto-save on change:
- Text inputs / textareas → patch `onBlur`
- Toggle / Select / Switch → patch immediately `onValueChange`/`onCheckedChange`
- Every save shows a sonner toast: `toast.success('Saved')` or `toast.error('Failed to save')`
- Mount `<Toaster />` once in the layout
