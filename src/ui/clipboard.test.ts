import { afterEach, describe, expect, it, vi } from "vitest";
import { copyToClipboard } from "./clipboard";

const TEXT = "https://example.test/?room=K7QX";

describe("copyToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("copies_when_the_browser_allows_it", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyToClipboard(TEXT)).toBe(true);
    expect(writeText).toHaveBeenCalledWith(TEXT);
  });

  it("reports_a_refusal", async () => {
    const writeText = () => Promise.reject(new Error("denied"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyToClipboard(TEXT)).toBe(false);
  });

  it("reports_a_page_with_no_clipboard", async () => {
    vi.stubGlobal("navigator", {});
    expect(await copyToClipboard(TEXT)).toBe(false);
  });
});
