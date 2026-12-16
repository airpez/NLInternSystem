import { describe, expect, it } from "vitest";

import { apiKeyLast4, decryptApiKey, encryptApiKey, maskApiKey } from "@/lib/ai-key-crypto";

describe("AI key crypto", () => {
  it("round-trips a key and shows only the last 4 characters", () => {
    const secret = "test-encryption-secret";
    const key = "xai-test-key-1234";
    const hidden = encryptApiKey(key, secret);
    expect(hidden).not.toContain(key);
    expect(decryptApiKey(hidden, secret)).toBe(key);
    expect(apiKeyLast4(key)).toBe("1234");
    expect(maskApiKey(key)).toBe("••••1234");
    expect(maskApiKey(key).includes(key.slice(0, 8))).toBe(false);
  });
});
