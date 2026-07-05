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
        body: "Copy the URL above and paste it into the server URL field.",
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
        body: "Click Create app and paste the server URL above into the server URL field.",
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
        body: "Give the connection a name and paste the URL above into the server URL field.",
      },
      {
        title: "Click Create",
        body: "Save the tool. Your agent can now call this toolkit during conversations.",
      },
    ],
  },
]
