import { Heading } from "@repo/ui/components/heading";

/**
 * Sub-heading for a block inside a `Section` — a stat row, a group of policy
 * fields, one panel's worth of settings.
 *
 * `Section.Heading` is the section's own title and this is the level under it.
 * There is no third level anywhere on /admin/suggestions on purpose: the page
 * is a readout, a dial, and the detail behind them, and a heading depth past
 * two is how a readout turns back into the wall it was.
 */
export function GroupHeading({ children }: { children: React.ReactNode }) {
  return (
    <Heading as="h3" size="h6" className="uppercase tracking-wide text-muted-foreground">
      {children}
    </Heading>
  );
}
