// app/api/auth/callback/route.ts
import { NextRequest } from "next/server";
import shopify, { authenticate } from "@/lib/shopify.server";
import { prisma } from "@/lib/prisma.server";

export async function GET(req: NextRequest) {
  const { session, redirect } = await authenticate.callback(req);

  // Upsert store settings on first install
  await prisma.storeSettings.upsert({
    where: { shop: session.shop },
    update: {},
    create: {
      shop: session.shop,
      plan: "STARTER",
    },
  });

  return redirect;
}
