import "server-only";
import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";

// Reuses one SESv2Client per region across requests so TCP/TLS connections and
// IMDSv2 temporary role credentials are cached cleanly.
const clientsByRegion = new Map<string, SESv2Client>();

function getSesClient(region: string): SESv2Client {
  let client = clientsByRegion.get(region);
  if (client === undefined) {
    client = new SESv2Client({ region });
    clientsByRegion.set(region, client);
  }
  return client;
}

export type SesEmailSender = Readonly<{
  send: (command: SendEmailCommand) => Promise<unknown>;
}>;

export type SendMagicLinkEmailInput = Readonly<{
  to: string;
  url: string;
  fromAddress: string;
  region: string;
  client?: SesEmailSender;
}>;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Sends a single-use Sonophile sign-in link via Amazon SES v2 in the selected
 * Region (`eu-north-1`). Never logs the link or token.
 */
export async function sendMagicLinkEmail({
  to,
  url,
  fromAddress,
  region,
  client,
}: SendMagicLinkEmailInput): Promise<void> {
  const ses = client ?? getSesClient(region);
  const safeUrl = escapeHtml(url);

  const command = new SendEmailCommand({
    FromEmailAddress: fromAddress,
    Destination: {
      ToAddresses: [to],
    },
    Content: {
      Simple: {
        Subject: {
          Charset: "UTF-8",
          Data: "Sign in to Sonophile",
        },
        Body: {
          Text: {
            Charset: "UTF-8",
            Data: [
              "Sign in to Sonophile using this single-use link (expires in 10 minutes):",
              "",
              url,
              "",
              "If you did not ask for this link, you can safely ignore this email.",
            ].join("\n"),
          },
          Html: {
            Charset: "UTF-8",
            Data: [
              "<p>Click the link below to sign in to Sonophile (single-use, expires in 10 minutes):</p>",
              `<p><a href="${safeUrl}">Sign in to Sonophile</a></p>`,
              "<p>If you did not ask for this link, you can safely ignore this email.</p>",
            ].join(""),
          },
        },
      },
    },
  });

  await ses.send(command);
}
