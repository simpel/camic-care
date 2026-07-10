import Link from "next/link";
import { prisma } from "@repo/db";

export default async function AdminStatisticsPage() {
  const [userCount, techniqueCount, schoolCount, categoryCount, usageCount, mostUsed] =
    await Promise.all([
      prisma.user.count(),
      prisma.technique.count(),
      prisma.school.count(),
      prisma.category.count(),
      prisma.techniqueUsage.count(),
      prisma.technique.findMany({
        orderBy: { usageCount: "desc" },
        take: 5,
        include: { category: true },
      }),
    ]);

  const stats = [
    { label: "Users", value: userCount },
    { label: "Techniques", value: techniqueCount },
    { label: "Schools", value: schoolCount },
    { label: "Categories", value: categoryCount },
    { label: "Sessions logged", value: usageCount },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-8">
      <section className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold">Statistics</h1>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-1">
              <span className="text-3xl font-semibold tabular-nums">{stat.value}</span>
              <span className="text-sm text-muted-foreground">{stat.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-2xl font-semibold">Most used techniques</h2>
        <div className="flex flex-col gap-5">
          {mostUsed.map((technique) => (
            <Link
              key={technique.id}
              href={`/techniques/${technique.slug}`}
              className="group flex items-baseline justify-between gap-4"
            >
              <div className="flex flex-col gap-1">
                <span className="font-heading text-xs font-normal text-muted-foreground">
                  {technique.category.name}
                </span>
                <span className="text-base font-medium group-hover:underline">
                  {technique.name}
                </span>
              </div>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {technique.usageCount} uses
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
