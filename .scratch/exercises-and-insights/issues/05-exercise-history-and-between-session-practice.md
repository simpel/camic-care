# Ticket 05: Exercise History & Between-Session Independent Practice

Type: task
Status: open
Blocked by: 01, 03

## Question

How should users view past completed exercise submissions, edit saved entries, or launch standalone exercises for between-session independent practice from `/techniques/[slug]` and `/account`?

## Details

- **Owner**: Web Application Pages (`apps/web/app/(authenticated)/techniques/[slug]`, `apps/web/app/(authenticated)/account`)
- **Key Requirements**:
  1. Add "Practice Exercise" interactive section on technique detail pages (`/techniques/[slug]`).
  2. Render past submitted exercise entries under "My History" on technique pages and in session summary sheets.
  3. Support standalone exercise execution without requiring an active AI chat thread (saving results as independent practice).
