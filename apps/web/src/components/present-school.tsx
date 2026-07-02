import { ArrowUpRight } from "lucide-react"

interface ToolItem {
  id: string
  name: string
  description: string
}

interface PresentSchoolProps {
  title: string
  tools: ToolItem[]
}

export function PresentSchool({ title, tools }: PresentSchoolProps) {
  return (
    <section aria-labelledby="school-heading">
      <h2
        id="school-heading"
        className="font-heading text-2xl text-foreground mb-8"
      >
        {title}
      </h2>

      <ul className="space-y-8" role="list">
        {tools.map((tool) => (
          <li key={tool.id}>
            <a
              href={`/tools/${tool.id}`}
              className="text-base font-medium text-foreground underline-offset-2 hover:underline transition-colors"
            >
              {tool.name}
              <ArrowUpRight className="inline h-3.5 w-3.5 ml-1 opacity-60" />
            </a>
            <p className="text-sm text-muted-foreground leading-relaxed mt-1">
              {tool.description}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
