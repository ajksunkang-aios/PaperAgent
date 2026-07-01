import type { ChatMessage } from "../types.js";
import { getLlmConfig, validateLlmConfig, type LlmProtocol } from "../config/llmConfig.js";
import { anthropicChatComplete, anthropicChatStream, openAiChatComplete, openAiChatStream, openAiEmbed } from "./protocols.js";

export interface LLMProvider {
  protocol: LlmProtocol;
  embed(texts: string[]): Promise<number[][]>;
  chatComplete(messages: ChatMessage[]): Promise<string>;
  chatStream(messages: ChatMessage[]): AsyncGenerator<string>;
}

export function getProvider(): LLMProvider {
  const config = getLlmConfig();
  const error = validateLlmConfig(config);
  if (error) throw new Error(error);

  return {
    protocol: config.protocol,
    embed: (texts) => openAiEmbed(config, texts),
    chatComplete: (messages) =>
      config.protocol === "anthropic"
        ? anthropicChatComplete(config, messages)
        : openAiChatComplete(config, messages),
    chatStream: (messages) =>
      config.protocol === "anthropic"
        ? anthropicChatStream(config, messages)
        : openAiChatStream(config, messages),
  };
}

export function listProtocols(): LlmProtocol[] {
  return ["openai", "anthropic"];
}
