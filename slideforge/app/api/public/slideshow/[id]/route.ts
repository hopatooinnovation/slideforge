// app/api/public/slideshow/[id]/route.ts
// Unauthenticated endpoint — returns only public slide data for rendering on storefronts

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma.server";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const slideshow = await prisma.slideshow.findFirst({
    where: { id: params.id, status: "LIVE" },
    select: {
      id: true,
      name: true,
      layout: true,
      accent: true,
      font: true,
      settings: true,
      slides: {
        where: {},
        select: {
          id: true,
          order: true,
          imageUrl: true,
          link: true,
          linkTarget: true,
          alt: true,
          caption: true,
          fit: true,
          position: true,
          adjustments: true,
        },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!slideshow) {
    return NextResponse.json({ error: "Not found or not live" }, { status: 404 });
  }

  return NextResponse.json(
    { slideshow },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30",
        "Access-Control-Allow-Origin": "*", // Storefronts need CORS
      },
    }
  );
}
