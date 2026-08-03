import { NextResponse, type NextRequest } from "next/server";
import { auth, DEV_MAGIC_LINK_HEADER } from "@/lib/auth";
import { prisma } from "@repo/db";

export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not available in production" }, { status: 404 });
  }

  const { user } = (await request.json()) as { user: string };

  // Look up the dev user by their ID pattern
  const devUser = await prisma.user.findUnique({
    where: { id: user },
    select: { email: true },
  });

  if (!devUser?.email) {
    return NextResponse.json({ error: "Unknown dev user" }, { status: 400 });
  }

  await auth.api.signInMagicLink({
    body: { email: devUser.email },
    headers: new Headers({ [DEV_MAGIC_LINK_HEADER]: "1" }),
  });

  const token = globalThis.__devMagicLinkToken;
  globalThis.__devMagicLinkToken = undefined;
  if (!token) {
    return NextResponse.json({ error: "Failed to mint dev session" }, { status: 500 });
  }

  const authResponse = await auth.api.magicLinkVerify({
    query: { token },
    headers: new Headers({ [DEV_MAGIC_LINK_HEADER]: "1" }),
    asResponse: true,
  });
  return forwardSessionCookies(authResponse);
}

function forwardSessionCookies(authResponse: Response) {
  const response = NextResponse.json({ status: true });
  for (const cookie of authResponse.headers.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}
