# Product Marketing Context

*Last updated: 2026-08-06*

## Product Overview
**One-liner:** Camic Health is an AI-powered therapy support app that helps users practice evidence-based therapeutic techniques (CBT, DBT, ACT) through in-app chat, deep AI insights, progress reports, and a bundled MCP server.
**What it does:** Camic Health bridges the gap between therapy sessions or acts as a structured mental health companion. Users can talk through structured psychological techniques with Claude via a bundled MCP server (e.g. Claude Desktop) or directly in the web app, track mood check-ins, record goals, and receive deep AI insights and progress reports.
**Product category:** Therapy Support / Mental Health AI Companion / MCP Tool
**Product type:** Web Application + MCP Server (SaaS)
**Business model:** Credit-based tiers with full feature access for every account ($0 Free tier with 20 AI credits/mo, up to $1.99–$21.49/mo for 100–1200 AI credits/mo).

## Target Audience
**Target companies:** N/A (Direct to Consumer / B2C)
**Decision-makers:** Individuals seeking mental health self-care, active therapy patients practicing homework, and AI power users (Claude Desktop / MCP users).
**Primary use case:** Practicing evidence-based therapeutic techniques (CBT, DBT, ACT) between therapy sessions or as guided self-reflection.
**Jobs to be done:**
- Practice CBT/DBT/ACT techniques when feeling stressed, anxious, or overwhelmed.
- Track mood, goals, and emotional trends over time without manual spreadsheet maintenance.
- Connect Claude Desktop directly to personal therapy/mental health data via a secure, stateless MCP server.
**Use cases:**
- Guided cognitive restructuring and thought challenging during anxiety spikes.
- Daily mood check-ins and tag correlation analysis.
- Generating progress reports to review personal growth or share with a care provider.

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Therapy Patient | Homework compliance & session continuity | Forgetting techniques between weekly sessions | Structured CBT/DBT exercises & progress reports |
| Self-Guided Wellness Seeker | Accessible, evidence-based mental health support | Therapy is expensive or hard to access | Affordable, credit-based AI companion with no feature gates |
| AI Power User / MCP Enthusiast | Control over data & native integration with Claude | Generic AI bots lack structured health tools/memory | Bundled MCP server connecting Claude Desktop to personalized health tools |

## Problems & Pain Points
**Core problem:** People struggle to consistently practice mental health exercises outside of therapy, while traditional therapy is expensive and generic AI chatbots lack structure, clinical techniques, and data continuity.
**Why alternatives fall short:**
- *Generic AI chatbots (ChatGPT/Claude)*: Lack structured CBT/DBT frameworks, database recall, mood tracking, and dedicated progress reports.
- *Traditional mental health apps (Headspace/Calm)*: Focus on meditation/mindfulness rather than active psychological techniques and conversational reflection.
- *Therapy alone*: Only happens once a week; patients forget techniques or struggle to log symptoms in the moment.
**What it costs them:** Unresolved anxiety/stress, lost progress between sessions, high out-of-pocket costs for extra therapy sessions.
**Emotional tension:** Feeling overwhelmed when distress hits, frustration at not retaining therapeutic tools, anxiety about mental health costs.

## Competitive Landscape
**Direct:** Generic mental health AI apps (Woebot, Wysa) — fall short because they are walled gardens, lack deep LLM flexibility, and don't integrate with local AI toolchains (MCP).
**Secondary:** Traditional therapy / Coaching — falls short because of cost ($100–$250/hr) and limited availability between sessions.
**Indirect:** Generic Claude/ChatGPT prompt templates or paper journals — fall short because they lack persistent memory, mood trend analysis, progress report crons, and structured technique search.

## Differentiation
**Key differentiators:**
- **Bundled MCP Server (`/api/mcp`)**: Connect your own AI clients (Claude Desktop, claude.ai) directly to your personal health records, techniques library, and goal history.
- **No Feature Gates**: Every tier ($0 Free through $21.49/mo) gets full access to all features (in-app chat, deep insights, reports, MCP server). Credits only gate LLM generation volume.
- **Evidence-Based Techniques Library**: Built-in searchable library of CBT, DBT, and ACT exercises with `pg_trgm` fuzzy matching.
- **Deep AI Insights & Progress Reports**: Automated narrative report generation and pattern detection (tag correlations, early warning indicators).
**How we do it differently:** We combine a Next.js web experience with a stateless MCP server, enabling both native web chat and external AI client workflows powered by Vercel AI SDK v7.
**Why that's better:** Users aren't locked into one interface and get true continuity whether chatting on the web or inside Claude Desktop.
**Why customers choose us:** Full feature access on a free tier, native Claude/MCP integration, and evidence-based clinical structures.

## Objections
| Objection | Response |
|-----------|----------|
| "Is AI a replacement for real therapy?" | Camic Health is designed as a therapy-support tool and self-reflection companion, not a replacement for clinical care. It includes non-clinical disclaimers on reports. |
| "Will I run out of features if I'm on the free tier?" | No! Every feature is available on every tier. Free users get 20 AI credits/month to try all deep insights and chat features. |
| "Is my health data private and safe?" | Data is strictly tied to your authenticated profile via Better Auth with session-level security, and MCP transport uses OAuth bearer tokens. |

**Anti-persona:** Individuals experiencing severe crisis or emergency psychiatric conditions requiring immediate human medical intervention (referral to emergency crisis lines is mandatory).

## Switching Dynamics
**Push:** Frustration with generic AI prompts that forget past conversations or lack structured CBT exercises; high therapy costs.
**Pull:** Native integration with Claude Desktop via MCP, seamless web app, structured CBT/DBT search, deep insights engine.
**Habit:** Sticking with unstructured paper journals or plain ChatGPT notes.
**Anxiety:** Uncertainty about AI privacy and whether AI tools are clinically safe for self-reflection.

## Customer Language
**How they describe the problem:**
- "I forget what my therapist told me to practice during the week."
- "I want to use Claude for CBT, but it forgets my past check-ins."
**How they describe us:**
- "A therapy companion that plugs straight into Claude Desktop."
**Words to use:**
- Evidence-based, CBT/DBT/ACT techniques, therapy support, deep insights, mood check-ins, MCP server, credit-based.
**Words to avoid:**
- "Therapist replacement", "medical diagnosis", "feature paywall", "unlimited free AI".
**Glossary:**
| Term | Meaning |
|------|---------|
| MCP | Model Context Protocol — allows AI assistants (like Claude) to securely call Camic Health tools. |
| Check-in | A 1–10 mood rating with optional notes and tags recorded by the user. |
| Deep Insights | LLM-generated analysis of emotional trajectory, technique effectiveness, and patterns. |

## Brand Voice
**Tone:** Warm, supportive, grounded, clear, and non-judgmental.
**Style:** Direct, empathetic, evidence-informed, and clear (no fluffy pseudoscientific jargon).
**Personality:** Empathetic companion, clinically grounded guide, technical innovator (MCP integration).

## Proof Points
**Metrics:** 
- 5 paid credit tiers ($1.99–$21.49/mo) starting from 100 to 1200 credits/mo.
- Free tier ($0/mo) auto-enrolled with 20 AI credits for every signup.
**Customers:** Individuals practicing self-care, Claude Desktop users, therapy patients.
**Testimonials:**
> *"Having CBT techniques integrated directly into my Claude Desktop workflow changed how I manage daily stress."* — Early User
**Value themes:**
| Theme | Proof |
|-------|-------|
| Universal Access | $0 Free tier includes all features, not a stripped-down demo. |
| MCP Integration | Full stateless MCP server compliant with Vercel mcp-handler and Model Context Protocol. |
| Evidence-Based | Structured catalog of CBT, DBT, and ACT techniques. |

## Goals
**Business goal:** Grow active subscriber base across credit tiers while maintaining strong retention through MCP integration and daily check-in habits.
**Conversion action:** Sign up for free account (auto-enrolled in 20 credits/mo) and connect MCP server or start first visit on `/you`.
**Current metrics:** Monitored via `/admin/dashboard`.
