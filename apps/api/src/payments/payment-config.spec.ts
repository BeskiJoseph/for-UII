import { describe, expect, it } from "vitest";
import { describePaymentConfig, PaymentConfigError, resolvePaymentConfig, type PaymentEnv } from "./payment-config.js";

const base: PaymentEnv = {
  NODE_ENV: "development",
  PAYMENT_PROVIDER: "razorpay",
  ALLOW_FAKE_PAYMENTS: "false",
  RAZORPAY_MODE: "test",
  RAZORPAY_KEY_ID: "rzp_test_aBcDeFgH12345678",
  RAZORPAY_KEY_SECRET: "unitTestKeySecret_9f8e7d6c5b4a",
  RAZORPAY_WEBHOOK_SECRET: "unitTestWebhookSecret_1a2b3c4d5e6f7a8b",
};
const live: PaymentEnv = {
  ...base,
  NODE_ENV: "production",
  RAZORPAY_MODE: "live",
  RAZORPAY_KEY_ID: "rzp_live_Zy9Xw8Vu7Ts6Rq5P",
  RAZORPAY_KEY_SECRET: "liveKeySecretForUnitTests_0011223344",
  RAZORPAY_WEBHOOK_SECRET: "liveWebhookSecretForUnitTests_55667788",
};

function problems(env: PaymentEnv): string[] {
  try {
    resolvePaymentConfig(env);
  } catch (e) {
    if (e instanceof PaymentConfigError) return e.problems;
    throw e;
  }
  return [];
}

describe("payment configuration", () => {
  it("accepts a complete Test Mode configuration", () => {
    const c = resolvePaymentConfig(base);
    expect(c).toMatchObject({ provider: "razorpay", mode: "test", livemode: false });
  });

  it("accepts a complete Live Mode configuration only in production", () => {
    expect(resolvePaymentConfig(live)).toMatchObject({ provider: "razorpay", mode: "live", livemode: true });
    expect(problems({ ...live, NODE_ENV: "development" }).join(" ")).toMatch(/live requires NODE_ENV=production/);
  });

  it.each([
    ["RAZORPAY_KEY_ID", /RAZORPAY_KEY_ID is required/],
    ["RAZORPAY_KEY_SECRET", /RAZORPAY_KEY_SECRET is required/],
    ["RAZORPAY_WEBHOOK_SECRET", /RAZORPAY_WEBHOOK_SECRET is required/],
    ["RAZORPAY_MODE", /RAZORPAY_MODE is required/],
  ] as const)("rejects a missing %s", (name, message) => {
    expect(problems({ ...base, [name]: "" }).join(" ")).toMatch(message);
  });

  it("rejects a live key used with RAZORPAY_MODE=test and the reverse", () => {
    expect(problems({ ...base, RAZORPAY_KEY_ID: "rzp_live_Zy9Xw8Vu7Ts6Rq5P" }).join(" ")).toMatch(/does not match the key id/);
    expect(problems({ ...live, RAZORPAY_MODE: "test", NODE_ENV: "production" }).join(" ")).toMatch(/does not match the key id/);
  });

  it("rejects malformed key ids, placeholders and short secrets", () => {
    expect(problems({ ...base, RAZORPAY_KEY_ID: "key_123" }).join(" ")).toMatch(/must look like/);
    expect(problems({ ...base, RAZORPAY_KEY_ID: "rzp_test_xxxxxxxxxxxxxx" }).join(" ")).toMatch(/placeholder/);
    expect(problems({ ...base, RAZORPAY_KEY_SECRET: "REPLACE_WITH_YOUR_KEY_SECRET" }).join(" ")).toMatch(/placeholder/);
    expect(problems({ ...base, RAZORPAY_KEY_SECRET: "short" }).join(" ")).toMatch(/too short/);
    expect(problems({ ...base, RAZORPAY_WEBHOOK_SECRET: "short" }).join(" ")).toMatch(/at least 16/);
  });

  it("requires a webhook secret different from the key secret", () => {
    expect(problems({ ...base, RAZORPAY_WEBHOOK_SECRET: base.RAZORPAY_KEY_SECRET }).join(" ")).toMatch(/different from RAZORPAY_KEY_SECRET/);
  });

  it("reports every problem at once and never echoes a secret value", () => {
    try {
      resolvePaymentConfig({ ...base, RAZORPAY_KEY_SECRET: "tooShort", RAZORPAY_WEBHOOK_SECRET: "" });
      expect.unreachable();
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toMatch(/RAZORPAY_KEY_SECRET/);
      expect(msg).toMatch(/RAZORPAY_WEBHOOK_SECRET/);
      expect(msg).not.toContain("tooShort");
      expect(msg).not.toContain(base.RAZORPAY_KEY_ID);
    }
  });

  it("rejects an unknown provider instead of falling back to anything", () => {
    expect(problems({ ...base, PAYMENT_PROVIDER: "stripe" }).join(" ")).toMatch(/must be "razorpay" or "fake"/);
    expect(problems({ ...base, PAYMENT_PROVIDER: "" }).join(" ")).toMatch(/must be "razorpay" or "fake"/);
  });
});

describe("fake payment bypass is impossible in production", () => {
  const fake: PaymentEnv = { ...base, PAYMENT_PROVIDER: "fake", ALLOW_FAKE_PAYMENTS: "true", RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "", RAZORPAY_WEBHOOK_SECRET: "", RAZORPAY_MODE: "" };

  it("allows the fake provider only with the explicit opt-in outside production", () => {
    expect(resolvePaymentConfig(fake)).toEqual({ provider: "fake" });
    expect(problems({ ...fake, ALLOW_FAKE_PAYMENTS: "false" }).join(" ")).toMatch(/requires ALLOW_FAKE_PAYMENTS=true/);
    expect(problems({ ...fake, ALLOW_FAKE_PAYMENTS: "" }).join(" ")).toMatch(/requires ALLOW_FAKE_PAYMENTS=true/);
  });

  it("refuses the fake provider when NODE_ENV=production, even with the opt-in", () => {
    expect(problems({ ...fake, NODE_ENV: "production" }).join(" ")).toMatch(/not allowed when NODE_ENV=production/);
  });

  it("refuses the opt-in flag in production even when Razorpay is selected", () => {
    expect(problems({ ...live, ALLOW_FAKE_PAYMENTS: "true" }).join(" ")).toMatch(/ALLOW_FAKE_PAYMENTS=true must not be set/);
  });

  it("refuses to combine the fake provider with live credentials or live mode", () => {
    expect(problems({ ...fake, RAZORPAY_MODE: "live" }).join(" ")).toMatch(/cannot be combined/);
    expect(problems({ ...fake, RAZORPAY_KEY_ID: "rzp_live_Zy9Xw8Vu7Ts6Rq5P" }).join(" ")).toMatch(/LIVE key id/);
  });
});

describe("startup description", () => {
  it("states the mode explicitly and contains no secret", () => {
    const line = describePaymentConfig(resolvePaymentConfig(base));
    expect(line).toMatch(/TEST MODE/);
    expect(line).not.toContain(base.RAZORPAY_KEY_SECRET);
    expect(line).not.toContain(base.RAZORPAY_WEBHOOK_SECRET);
    expect(line).not.toContain(base.RAZORPAY_KEY_ID); // only a masked form of the public id
    expect(describePaymentConfig(resolvePaymentConfig(live))).toMatch(/LIVE MODE \(real money\)/);
  });
});
