import type {
  AICompletionRequest,
  AICompletionResponse,
  AIModelProvider
} from "./provider.interface";

export class MockAIProvider implements AIModelProvider {
  async complete(
    request: AICompletionRequest
  ): Promise<AICompletionResponse> {
    const lastMessage = [...request.messages]
      .reverse()
      .find(message => message.role === "user");

    const input = lastMessage?.content ?? "";

    return {
      content:
        `EnterpriseX AI demo received your request: "${input}". ` +
        "This is a deterministic mock response. No external LLM was called.",
      model: request.model,
      provider: "mock",
      usage: {
        inputTokens: Math.ceil(input.length / 4),
        outputTokens: Math.ceil(input.length / 3)
      }
    };
  }
}
