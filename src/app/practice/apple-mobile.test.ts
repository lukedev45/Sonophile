import { describe, expect, it } from "vitest";
import { isAppleMobile } from "./apple-mobile";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
const IPAD_MOBILE_SITE =
  "Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1";
// iPadOS asks for desktop sites by default, and then says it is a Mac.
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("isAppleMobile", () => {
  it.each([
    ["Safari on iPhone", IPHONE_SAFARI, 5],
    ["Chrome on iPhone (also WebKit)", IPHONE_CHROME, 5],
    ["an iPad asking for mobile sites", IPAD_MOBILE_SITE, 5],
    ["an iPad asking for desktop sites", MAC_SAFARI, 5],
  ])("recognises %s", (_, userAgent, maxTouchPoints) => {
    expect(isAppleMobile({ userAgent, maxTouchPoints })).toBe(true);
  });

  it.each([
    ["a Mac, which has no touch screen", MAC_SAFARI, 0],
    ["Android", ANDROID_CHROME, 5],
    ["Windows, even with a touch screen", WINDOWS_CHROME, 10],
  ])("does not count %s", (_, userAgent, maxTouchPoints) => {
    expect(isAppleMobile({ userAgent, maxTouchPoints })).toBe(false);
  });
});
