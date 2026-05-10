// lib/shopify.server.ts
import { shopifyApp } from "@shopify/shopify-app-remix/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import { ApiVersion } from "@shopify/shopify-api";
import { prisma } from "./prisma.server";

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY!,
  apiSecretKey: process.env.SHOPIFY_API_SECRET!,
  apiVersion: ApiVersion.January25,
  scopes: process.env.SCOPES?.split(",") ?? [
    "read_products",
    "write_products",
    "read_themes",
    "write_themes",
    "read_files",
    "write_files",
    "read_script_tags",
    "write_script_tags",
  ],
  appUrl: process.env.SHOPIFY_APP_URL!,
  authPathPrefix: "/api/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  billing: {
    starter: {
      lineItems: [
        {
          amount: 9,
          currencyCode: "USD",
          interval: "EVERY_30_DAYS" as const,
          name: "SlideForge Starter",
          terms: "Up to 10 slideshows, all layout templates",
          trialDays: 14,
        },
      ],
    },
    pro: {
      lineItems: [
        {
          amount: 29,
          currencyCode: "USD",
          interval: "EVERY_30_DAYS" as const,
          name: "SlideForge Pro",
          terms: "Unlimited slideshows, brand kit, scheduling",
          trialDays: 14,
        },
      ],
    },
    agency: {
      lineItems: [
        {
          amount: 79,
          currencyCode: "USD",
          interval: "EVERY_30_DAYS" as const,
          name: "SlideForge Agency",
          terms: "Multi-store, white-label, API access",
          trialDays: 14,
        },
      ],
    },
  },
});

export default shopify;
export const {
  apiVersion,
  addDocumentResponseHeaders,
  authenticate,
  unauthenticated,
  login,
  registerWebhooks,
  sessionStorage,
} = shopify;
