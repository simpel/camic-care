import Link from "next/link";
import { prisma } from "@repo/db";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";

export default async function AdminTechniquesPage() {
  const techniques = await prisma.technique.findMany({
    include: { school: true, category: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Techniques</h1>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>School</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Uses</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {techniques.map((technique) => (
            <TableRow key={technique.id}>
              <TableCell>
                <Link
                  href={`/techniques/${technique.slug}/edit`}
                  className="font-medium hover:underline"
                >
                  {technique.name}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">{technique.school.name}</TableCell>
              <TableCell className="text-muted-foreground">
                {technique.category.name}
              </TableCell>
              <TableCell className="text-right tabular-nums">{technique.usageCount}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
