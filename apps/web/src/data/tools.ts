export type Tool = {
  id: string
  name: string
  description: string
  examplePrompt: string
  school?: string
  isMeta?: boolean
  /** When false the tool is hidden from public listings. Defaults to true. */
  public?: boolean
}

export const tools: Tool[] = [
  // — Meta —
  {
    id: "therapy-orchestrator",
    name: "Therapy Orchestrator",
    description:
      "Not sure where to start? Describe what you're struggling with and the orchestrator recommends the right method — and warns if any tools in your session shouldn't be mixed.",
    examplePrompt: "I keep spiralling into negative thoughts about work — what should I try?",
    isMeta: true,
  },
  {
    id: "progress-check-in",
    name: "Progress Check-In",
    description:
      "Reviews your session so far and gives a structured progress assessment with a recommended next step.",
    examplePrompt: "How am I doing? I feel a bit calmer but still uncertain about next steps.",
    isMeta: true,
  },
  {
    id: "explain-technique",
    name: "Explain a Technique",
    description: "Explains what a therapy method is, how it works, and when to use it — before or instead of invoking it.",
    examplePrompt: "What is cognitive reframing and when should I use it?",
    isMeta: true,
  },
  // — CBT —
  {
    id: "reframing",
    name: "Cognitive Reframing",
    description:
      "Examine automatic negative thoughts, spot cognitive distortions, and build a more balanced perspective using CBT's thought record framework.",
    examplePrompt: "Help me reframe a situation I'm struggling with",
    school: "CBT",
  },
  {
    id: "behavioral-activation",
    name: "Behavioural Activation",
    description:
      "Break the low-mood withdrawal cycle by scheduling small activities across pleasure, achievement, social, physical, and meaningful categories.",
    examplePrompt: "I've been flat and withdrawn — help me get moving again",
    school: "CBT",
  },
  // — Psychodynamic —
  {
    id: "free-association",
    name: "Free Association",
    description:
      "Surface unconscious patterns through uncensored stream-of-consciousness, starting from a word, image, or dream fragment.",
    examplePrompt: "I keep ending up in the same relationship patterns — let's try free association starting from 'abandon'",
    school: "Psychodynamic",
  },
  // — Humanistic —
  {
    id: "empty-chair",
    name: "Empty Chair",
    description:
      "Work through unfinished business with another person, a past self, or an inner part via a structured Gestalt two-chair dialogue.",
    examplePrompt: "There's something I never said to my father — can we do the empty chair?",
    school: "Humanistic",
  },
  // — ACT —
  {
    id: "values-clarification",
    name: "Values Clarification",
    description:
      "Distinguish genuine values from goals and 'should' rules, then identify one committed action in an area of life that matters to you.",
    examplePrompt: "I feel directionless — help me figure out what actually matters to me",
    school: "ACT",
  },
  // — DBT —
  {
    id: "radical-acceptance",
    name: "Radical Acceptance",
    description:
      "Stop fighting an unchangeable reality and reduce suffering through the DBT 'turning the mind' practice and body-based acceptance.",
    examplePrompt: "I can't stop resisting what happened — help me practise radical acceptance",
    school: "DBT",
  },
  // — Behavioral —
  {
    id: "systematic-desensitization",
    name: "Systematic Desensitisation",
    description:
      "Gradually reduce a specific fear or phobia by building a 10-step anxiety hierarchy and pairing it with Progressive Muscle Relaxation.",
    examplePrompt: "I have a fear of flying — let's build a desensitisation plan",
    school: "Behavioral",
  },
  // — Mindfulness —
  {
    id: "body-scan",
    name: "Body Scan",
    description:
      "A guided mindfulness body scan that moves attention systematically through the body to develop present-moment awareness. Available in short, medium, and long formats.",
    examplePrompt: "Guide me through a 15-minute body scan",
    school: "Mindfulness",
  },
  // — Somatic —
  {
    id: "grounding-techniques",
    name: "Grounding Techniques",
    description:
      "Re-establish safety and reduce anxiety with somatic grounding — technique selected automatically based on your current activation level.",
    examplePrompt: "I'm feeling really anxious right now, my anxiety is about an 8 out of 10",
    school: "Somatic",
  },
  // — Narrative —
  {
    id: "externalization",
    name: "Externalization",
    description:
      "Separate yourself from the problem — map its influence, find exceptions where it didn't win, and begin co-authoring an alternative story.",
    examplePrompt: "I feel like I am my depression — help me externalize it",
    school: "Narrative",
  },
  // — SFBT —
  {
    id: "miracle-question",
    name: "Miracle Question",
    description:
      "Envision a preferred future, find existing exceptions to the problem, and identify the next small step using the SFBT miracle question.",
    examplePrompt: "I feel hopeless and stuck — ask me the miracle question",
    school: "SFBT",
  },
  {
    id: "strengths-identification",
    name: "Strengths Identification",
    description:
      "Uncover the capacities you already have — mined from difficulties you've survived, roles you've held, and values you've lived under pressure.",
    examplePrompt: "I've lost sight of what I'm good at — help me identify my strengths",
    school: "SFBT",
  },
  // — Psychodynamic —
  {
    id: "inner-child",
    name: "Inner Child Work",
    description:
      "Make contact with the younger, vulnerable part of yourself that still carries early wounds — and offer what was missing at the time.",
    examplePrompt: "I want to work with the part of me that still feels like a scared child",
    school: "Psychodynamic",
  },
  // — Humanistic —
  {
    id: "two-chair",
    name: "Two-Chair Dialogue",
    description:
      "Give voice to both sides of an internal conflict — the critic and the criticised — and discover what each part actually needs.",
    examplePrompt: "I have a harsh inner critic — let's do a two-chair dialogue",
    school: "Humanistic",
  },
  {
    id: "life-review",
    name: "Life Review",
    description:
      "Look back at a significant period of your life with fresh eyes — finding meaning, patterns, and what still needs tending.",
    examplePrompt: "Help me review my twenties — I think a lot started there",
    school: "Humanistic",
  },
  // — CBT (new) —
  {
    id: "worry-postponement",
    name: "Worry Postponement",
    description:
      "Break the all-day worry loop by scheduling a dedicated worry period — moving rumination from everywhere to a contained daily window.",
    examplePrompt: "I worry constantly and can't turn it off — help me with worry postponement",
    school: "CBT",
  },
  {
    id: "cost-benefit-analysis",
    name: "Cost-Benefit Analysis",
    description:
      "Map the full picture of a decision or persistent behaviour — advantages and disadvantages of both options, weighted against what you value.",
    examplePrompt: "Help me do a cost-benefit analysis of staying in my current job",
    school: "CBT",
  },
  {
    id: "positive-data-log",
    name: "Positive Data Log",
    description:
      "Challenge a negative core belief by systematically collecting evidence that contradicts it — and examining why you usually dismiss that evidence.",
    examplePrompt: "I want to challenge my core belief that I'm a failure using a positive data log",
    school: "CBT",
  },
  // — DBT (new) —
  {
    id: "dbt-dear-man",
    name: "DEAR MAN",
    description:
      "Prepare for a difficult interpersonal conversation using the DBT DEAR MAN framework: ask clearly, express honestly, stay focused, negotiate.",
    examplePrompt: "Help me prepare a DEAR MAN for a conversation with my manager",
    school: "DBT",
  },
  {
    id: "wise-mind",
    name: "Wise Mind",
    description:
      "Access the integrated knowing that sits between pure emotion and pure logic — grounded in values, informed by both feeling and fact.",
    examplePrompt: "Help me access my Wise Mind about a decision I'm facing",
    school: "DBT",
  },
  // — Somatic (new) —
  {
    id: "safe-place",
    name: "Safe Place Visualisation",
    description:
      "Build a vivid internal refuge through all five senses and anchor it with a word and a physical touch — a resource to return to anytime.",
    examplePrompt: "Guide me through building a safe place I can use when I'm overwhelmed",
    school: "Somatic",
  },
  // — Mindfulness (new) —
  {
    id: "self-compassion-break",
    name: "Self-Compassion Break",
    description:
      "A brief three-step practice: acknowledge the pain, recognise you're not alone in it, and offer yourself the kindness you'd give a good friend.",
    examplePrompt: "I'm being really hard on myself right now — guide me through a self-compassion break",
    school: "Mindfulness",
  },
]

export type Step = {
  title: string
  body: string
  showUrl?: boolean
}

export type Provider = {
  id: string
  company: string
  name: string
  color: string
  tagline: string
  href: string
  cta: string
  steps: Step[]
}

export const providers: Provider[] = [
  {
    id: "claude",
    company: "Anthropic",
    name: "Claude",
    color: "#C15F3C",
    tagline: "Connect this toolkit to any Claude conversation.",
    href: "https://claude.ai/customize/connectors",
    cta: "Open Connectors",
    steps: [
      {
        title: "Sign in to Claude",
        body: "Go to claude.ai. A Pro or Max plan is required to add custom connectors.",
      },
      {
        title: "Open Connectors",
        body: 'Click Customize in the left sidebar, then select Connectors.',
      },
      {
        title: "Add a custom connector",
        body: 'Click + and choose Add custom connector.',
      },
      {
        title: "Paste the server URL",
        body: "Copy the URL below and paste it into the server URL field.",
        showUrl: true,
      },
      {
        title: "Save and enable",
        body: "Click Add to save. In any chat, click + → Connectors and toggle this connector on.",
      },
    ],
  },
  {
    id: "chatgpt",
    company: "OpenAI",
    name: "ChatGPT",
    color: "#10A37F",
    tagline: "Add this toolkit as a custom app in ChatGPT.",
    href: "https://chatgpt.com/settings",
    cta: "Open Settings",
    steps: [
      {
        title: "Sign in to ChatGPT",
        body: "Go to chatgpt.com. A Plus, Pro, Business, or Enterprise plan is required.",
      },
      {
        title: "Enable Developer mode",
        body: "Open Settings → Apps, scroll to Advanced settings, and toggle Developer mode on.",
      },
      {
        title: "Create an app",
        body: "Click Create app and paste the server URL below into the server URL field.",
        showUrl: true,
      },
      {
        title: "Activate in a chat",
        body: "Start a new conversation, click +, and select your app to enable it for that session.",
      },
    ],
  },
  {
    id: "copilot",
    company: "Microsoft",
    name: "Copilot Studio",
    color: "#0078D4",
    tagline: "Add this toolkit as an MCP tool in a Copilot agent.",
    href: "https://copilotstudio.microsoft.com",
    cta: "Open Copilot Studio",
    steps: [
      {
        title: "Sign in to Copilot Studio",
        body: "Go to copilotstudio.microsoft.com and sign in with your Microsoft account.",
      },
      {
        title: "Open or create an agent",
        body: "Select an existing agent from the home screen, or create a new one.",
      },
      {
        title: "Add a new tool",
        body: "Go to Tools → Add a tool → New tool → Model Context Protocol.",
      },
      {
        title: "Paste the server URL",
        body: "Give the connection a name and paste the URL below into the server URL field.",
        showUrl: true,
      },
      {
        title: "Click Create",
        body: "Save the tool. Your agent can now call this toolkit during conversations.",
      },
    ],
  },
]
