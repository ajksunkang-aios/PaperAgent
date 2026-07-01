import type { Request, Response } from "express";
import {
  getAllPresets,
  getEnvPresets,
  getPublicLlmConfig,
  resolveLlmConfig,
  saveLlmConfig,
  validateLlmConfig,
  type LlmProtocol,
} from "../config/llmConfig.js";
import { testLlmConnectivity } from "../llm/testConnectivity.js";

function readConfigBody(body: {
  protocol?: LlmProtocol;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  embeddingModel?: string;
  embeddingBaseUrl?: string;
}) {
  return body;
}

export function getLlmConfigHandler(_req: Request, res: Response): void {
  res.json({
    config: getPublicLlmConfig(),
    presets: getEnvPresets(),
    allPresets: getAllPresets(),
  });
}

export function putLlmConfigHandler(req: Request, res: Response): void {
  const body = readConfigBody(req.body);

  if (body.protocol && body.protocol !== "openai" && body.protocol !== "anthropic") {
    res.status(400).json({ error: "protocol must be openai or anthropic" });
    return;
  }

  try {
    const config = saveLlmConfig(body);
    res.json({ ok: true, config });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Failed to save config" });
  }
}

export async function testLlmConfigHandler(req: Request, res: Response): Promise<void> {
  const body = readConfigBody(req.body);
  const config = resolveLlmConfig(body);
  const validationError = validateLlmConfig(config);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  try {
    const result = await testLlmConnectivity(config);
    res.json({ ok: result.chat.ok && result.embedding.ok, result });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Connectivity test failed" });
  }
}
