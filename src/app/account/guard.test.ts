import { describe, expect, it, vi } from "vitest";
import { resolveAccountAccess } from "./guard";

describe("resolveAccountAccess", () => {
  it("redirects signed-out visitors to /sign-in", () => {
    const redirect = vi.fn((path: string): never => {
      throw new Error(`REDIRECT:${path}`);
    });

    expect(() => resolveAccountAccess(null, redirect)).toThrow(
      "REDIRECT:/sign-in",
    );
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("returns the signed-in user profile when a session exists", () => {
    const redirect = vi.fn((path: string): never => {
      throw new Error(`REDIRECT:${path}`);
    });

    const user = resolveAccountAccess(
      {
        user: {
          id: "u1",
          name: "Luke",
          email: "luke@example.com",
          emailVerified: true,
        },
      },
      redirect,
    );

    expect(user).toEqual({
      id: "u1",
      name: "Luke",
      email: "luke@example.com",
      emailVerified: true,
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});
