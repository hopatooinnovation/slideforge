// app/api/webhooks/route.ts
import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/shopify.server";
import { prisma } from "@/lib/prisma.server";

export async function POST(req: NextRequest) {
  const { topic, shop, payload } = await authenticate.webhook(req);

  switch (topic) {
    case "APP_UNINSTALLED": {
      // Clean up all data for this shop
      await prisma.slideshow.deleteMany({ where: { shop } });
      await prisma.storeSettings.deleteMany({ where: { shop } });
      await prisma.session.deleteMany({ where: { shop } });
      console.log(`[SlideForge] App uninstalled, data purged for ${shop}`);
      break;
    }

    case "CUSTOMERS_DATA_REQUEST":
    case "CUSTOMERS_REDACT": {
      // GDPR — we don't store customer PII, just ack
      console.log(`[SlideForge] GDPR ${topic} for ${shop}`);
      break;
    }

    case "SHOP_REDACT": {
      // GDPR shop redact — already handled by APP_UNINSTALLED
      console.log(`[SlideForge] GDPR SHOP_REDACT for ${shop}`);
      break;
    }

    default:
      console.log(`[SlideForge] Unhandled webhook: ${topic}`);
  }

  return NextResponse.json({ ok: true });
}
