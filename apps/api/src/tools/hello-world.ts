import { registry } from "./registry.js";

registry.register(
  {
    id: "hello-world",
    name: "Hello World",
    description: "A simple hello world tool that greets the provided name.",
    parameters: [
      {
        name: "name",
        type: "string",
        description: "The name to greet",
        required: true,
      },
    ],
    public: false,
  },
  async (request) => {
    const name = (request.args["name"] as string | undefined) ?? "World";
    return {
      toolId: "hello-world",
      success: true,
      data: { message: `Hello, ${name}!` },
    };
  }
);
