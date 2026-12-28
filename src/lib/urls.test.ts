import { afterEach, describe, expect, it, vi } from "vitest";
import { configuredRootDomain, emailLinkOrigin } from "./urls";

describe("root domain configuration", () => {
  it("uses the production default for missing or invalid values", () => {
    expect(configuredRootDomain()).toBe("barrechner.ch");
    expect(configuredRootDomain("")).toBe("barrechner.ch");
    expect(configuredRootDomain("://invalid")).toBe("barrechner.ch");
  });

  it("accepts a hostname or a complete URL without duplicating the protocol", () => {
    expect(configuredRootDomain("barrechner.ch")).toBe("barrechner.ch");
    expect(configuredRootDomain("https://barrechner.ch/")).toBe("barrechner.ch");
    expect(configuredRootDomain(" HTTP://BARRECHNER.CH/path ")).toBe("barrechner.ch");
  });
});

describe("links in emails", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("stay on the deployment that sent them", () => {
    vi.stubEnv("VERCEL_BRANCH_URL", "barrechner-git-x.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(emailLinkOrigin()).toBe("https://barrechner-git-x.vercel.app");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(emailLinkOrigin()).toBe("https://barrechner.ch");
  });
});
