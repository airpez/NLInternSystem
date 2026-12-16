import { describe, expect, it } from "vitest";

import {
  AI_PROVIDER_DEFAULTS,
  chatRequestUrl,
  keyStatus,
  parseAiSettings,
  readChatText,
  scrubSecret,
} from "@/lib/ai-settings";

describe("AI settings", () => {
  it("prefills Grok, Ollama, and a blank custom endpoint", () => {
    expect(AI_PROVIDER_DEFAULTS.grok).toMatchObject({ endpointUrl: "https://api.x.ai/v1", model: "grok-3-mini", envVar: "XAI_API_KEY" });
    expect(AI_PROVIDER_DEFAULTS.ollama).toMatchObject({ endpointUrl: "http://localhost:11434", model: "llama3.1:8b", envVar: null });
    expect(AI_PROVIDER_DEFAULTS.custom).toMatchObject({ endpointUrl: "", model: "", envVar: "AI_CUSTOM_API_KEY" });
    expect(parseAiSettings(null).provider).toBe("grok");
  });

  it("reports whether a key is set without echoing the key", () => {
    expect(keyStatus("grok", { xai: "secret-value", custom: "" })).toBe("set");
    expect(keyStatus("grok", { xai: "   ", custom: "other" })).toBe("missing");
    expect(keyStatus("custom", { custom: "secret-value" })).toBe("set");
    expect(keyStatus("custom", {})).toBe("missing");
    expect(keyStatus("ollama", {})).toBe("not_required");
    expect(JSON.stringify(keyStatus("grok", { xai: "secret-value" }))).not.toContain("secret-value");
  });

  it("builds chat URLs and scrubs secrets from errors", () => {
    expect(chatRequestUrl("grok", "https://api.x.ai/v1")).toBe("https://api.x.ai/v1/chat/completions");
    expect(chatRequestUrl("custom", "https://example.test/v1/")).toBe("https://example.test/v1/chat/completions");
    expect(chatRequestUrl("ollama", "http://localhost:11434")).toBe("http://localhost:11434/api/chat");
    expect(scrubSecret("nope Bearer sk-live-abcdefghijk", ["sk-live-abcdefghijk"])).not.toContain("abcdefghijk");
    expect(readChatText("grok", { choices: [{ message: { content: "OK" } }] })).toBe("OK");
    expect(readChatText("ollama", { message: { content: "OK" } })).toBe("OK");
  });
});
