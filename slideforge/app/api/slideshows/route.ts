// app/api/slideshows/route.ts
import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/shopify.server";
import { prisma } from "@/lib/prisma.server";
import { z } from "zod";

// ─── GET /api/slideshows ────────────────────────────────────
export async function GET(req: NextRequest) {
  const { session } = await authenticate.admin(req);

  const slideshows = await prisma.slideshow.findMany({
    where: { shop: session.shop },
    include: { slides: { orderBy: { order: "asc" } } },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ slideshows });
}

// ─── POST /api/slideshows ───────────────────────────────────
const CreateSchema = z.object({
  name: z.string().min(1).max(120),
  layout: z.enum(["MARQUEE","FULLSCREEN","FILMSTRIP","MOSAIC","CAROUSEL","LOGOBAND"]),
  status: z.enum(["DRAFT","LIVE","SCHEDULED"]).optional(),
  tag: z.string().optional(),
  accent: z.string().optional(),
  font: z.string().optional(),
  settings: z.record(z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  const { session } = await authenticate.admin(req);
  const body = await req.json();
  const data = CreateSchema.parse(body);

  const slideshow = await prisma.slideshow.create({
    data: {
      shop: session.shop,
      name: data.name,
      layout: data.layout,
      status: data.status ?? "DRAFT",
      tag: data.tag,
      accent: data.accent ?? "#6f5ef0",
      font: data.font ?? "Syne",
      settings: data.settings ?? {},
    },
    include: { slides: true },
  });

  return NextResponse.json({ slideshow }, { status: 201 });
}
