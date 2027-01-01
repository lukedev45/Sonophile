import { ImageResponse } from "next/og";
import {
  SONOPHILE_LOGO_CIRCLE_RADIUS,
  SONOPHILE_LOGO_PATH_D,
} from "../../sonophile-logo";

export const dynamic = "force-static";
export const dynamicParams = false;

type IconVariant = "192" | "512" | "512-maskable";

type IconConfig = Readonly<{
  size: number;
  maskable: boolean;
}>;

const ICON_VARIANTS: Readonly<Record<IconVariant, IconConfig>> = {
  "192": { size: 192, maskable: false },
  "512": { size: 512, maskable: false },
  "512-maskable": { size: 512, maskable: true },
};

function isIconVariant(value: string): value is IconVariant {
  return value === "192" || value === "512" || value === "512-maskable";
}

export function generateStaticParams(): Array<{ variant: IconVariant }> {
  return [{ variant: "192" }, { variant: "512" }, { variant: "512-maskable" }];
}

export async function GET(
  _request: Request,
  context: Readonly<{ params: Promise<{ variant: string }> }>,
): Promise<Response> {
  const { variant } = await context.params;
  if (!isIconVariant(variant)) {
    return new Response("Not found", { status: 404 });
  }

  const config = ICON_VARIANTS[variant];
  const svgSize = config.maskable
    ? Math.round(config.size * 0.72)
    : Math.round(config.size * 0.84);

  const image = new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        backgroundColor: config.maskable ? "#aedcb3" : "#fcf9f0",
      }}
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {!config.maskable && (
          <circle
            cx="32"
            cy="32"
            r={SONOPHILE_LOGO_CIRCLE_RADIUS}
            fill="#aedcb3"
          />
        )}
        <path fill="#ffffff" d={SONOPHILE_LOGO_PATH_D} />
      </svg>
    </div>,
    { width: config.size, height: config.size },
  );

  const headers = new Headers(image.headers);
  headers.set("Content-Type", "image/png");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  return new Response(image.body, { status: 200, headers });
}
