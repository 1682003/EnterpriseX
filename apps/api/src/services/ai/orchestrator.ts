import { env } from "../../config/env";
import type { AIModelProvider } from "./provider.interface";
import { MockAIProvider } from "./mock.provider";

export class AIOrchestrator {
  constructor(
    private readonly provider: AIModelProvider
  ) {}

  async assist(question: string) {
    const result = await this.provider.complete({
      model: env.AI_MODEL,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are an ERP application assistant. " +
            "Do not invent financial records or claim database access."
        },
        {
          role: "user",
          content: question
        }
      ]
    });

    return {
      answer: result.content,
      provider: result.provider,
      model: result.model,
      usage: result.usage
    };
  }
}

export const aiOrchestrator = new AIOrchestrator(
  new MockAIProvider()
);
