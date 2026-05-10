// app/api/slideshows/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/shopify.server";
import { prisma } from "@/lib/prisma.server";
import { z } from "zod";

type Params = { params: { id: string } };

async function getOwned(shop: string, id: string) {
  const ss = await prisma.slideshow.findFirst({
    where: { id, shop },
    include: { slides: { orderBy: { order: "asc" } } },
  });
  if (!ss) throw new Error("NOT_FOUND");
  return ss;
}

// ─── GET /api/slideshows/:id ────────────────────────────────
export async function GET(req: NextRequest, { params }: Params) {
  const { session } = await authenticate.admin(req);
  try {
    const slideshow = await getOwned(session.shop, params.id);
    return NextResponse.json({ slideshow });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}

// ─── PATCH /api/slideshows/:id ──────────────────────────────
const UpdateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  layout: z.enum(["MARQUEE","FULLSCREEN","FILMSTRIP","MOSAIC","CAROUSEL","LOGOBAND"]).optional(),
  status: z.enum(["DRAFT","LIVE","SCHEDULED"]).optional(),
  tag: z.string().optional(),
  accent: z.string().optional(),
  font: z.string().optional(),
  goLiveAt: z.string().datetime().optional().nullable(),
  expireAt: z.string().datetime().optional().nullable(),
  settings: z.record(z.unknown()).optional(),
  slides: z.array(z.object({
    id: z.string().optional(),
    order: z.number(),
    imageUrl: z.string().optional().nullable(),
    link: z.string().optional().nullable(),
    linkTarget: z.string().optional(),
    alt: z.string().optional().nullable(),
    caption: z.string().optional().nullable(),
    fit: z.string().optional(),
    position: z.string().optional(),
    adjustments: z.record(z.unknown()).optional(),
  })).optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const { session } = await authenticate.admin(req);
  try {
    await getOwned(session.shop, params.id);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json();
  const data = UpdateSchema.parse(body);
  const { slides, ...fields } = data;

  const slideshow = await prisma.$transaction(async (tx) => {
    const updated = await tx.slideshow.update({
      where: { id: params.id },
      data: {
        ...fields,
        goLiveAt: fields.goLiveAt ?? undefined,
        expireAt: fields.expireAt ?? undefined,
      },
    });

    if (slides !== undefined) {
      // Delete removed slides
      const incomingIds = slides.filter(s => s.id).map(s => s.id!);
      await tx.slide.deleteMany({
        where: { slideshowId: params.id, id: { notIn: incomingIds } },
      });

      // Upsert each slide
      for (const sl of slides) {
        await tx.slide.upsert({
          where: { id: sl.id ?? "new" },
          create: {
            slideshowId: params.id,
            order: sl.order,
            imageUrl: sl.imageUrl,
            link: sl.link,
            linkTarget: sl.linkTarget ?? "_self",
            alt: sl.alt,
            caption: sl.caption,
            fit: sl.fit ?? "cover",
            position: sl.position ?? "center",
            adjustments: sl.adjustments ?? {},
          },
          update: {
            order: sl.order,
            imageUrl: sl.imageUrl,
            link: sl.link,
            linkTarget: sl.linkTarget,
            alt: sl.alt,
            caption: sl.caption,
            fit: sl.fit,
            position: sl.position,
            adjustments: sl.adjustments,
          },
        });
      }
    }

    return tx.slideshow.findFirst({
      where: { id: params.id },
      include: { slides: { orderBy: { order: "asc" } } },
    });
  });

  return NextResponse.json({ slideshow });
}

// ─── DELETE /api/slideshows/:id ─────────────────────────────
export async function DELETE(req: NextRequest, { params }: Params) {
  const { session } = await authenticate.admin(req);
  try {
    await getOwned(session.shop, params.id);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.slideshow.delete({ where: { id: params.id } });
  return NextResponse.json({ deleted: true });
}
