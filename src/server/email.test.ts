import { SendEmailCommand } from "@aws-sdk/client-sesv2";
import { describe, expect, it, vi } from "vitest";
import { sendMagicLinkEmail } from "./email";

describe("sendMagicLinkEmail", () => {
  it("sends a single-use sign-in email via SES v2 without logging the token", async () => {
    const sentCommands: SendEmailCommand[] = [];
    const fakeClient = {
      send: vi.fn(async (command: SendEmailCommand) => {
        sentCommands.push(command);
        return {};
      }),
    };

    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await sendMagicLinkEmail({
        to: "musician@example.com",
        url: "https://sonophile.co.uk/api/auth/magic-link/verify?token=secret-token-123",
        fromAddress: "noreply@sonophile.co.uk",
        region: "eu-north-1",
        client: fakeClient,
      });

      expect(fakeClient.send).toHaveBeenCalledTimes(1);
      const command = sentCommands[0];
      expect(command).toBeInstanceOf(SendEmailCommand);
      expect(command?.input.FromEmailAddress).toBe("noreply@sonophile.co.uk");
      expect(command?.input.Destination?.ToAddresses).toEqual([
        "musician@example.com",
      ]);
      expect(command?.input.Content?.Simple?.Subject?.Data).toContain(
        "Sonophile",
      );
      expect(command?.input.Content?.Simple?.Body?.Text?.Data).toContain(
        "https://sonophile.co.uk/api/auth/magic-link/verify?token=secret-token-123",
      );
      expect(command?.input.Content?.Simple?.Body?.Html?.Data).toContain(
        "https://sonophile.co.uk/api/auth/magic-link/verify?token=secret-token-123",
      );
      expect(consoleSpy).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
