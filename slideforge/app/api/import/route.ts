// app/api/import/route.ts
import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/shopify.server";
import { prisma } from "@/lib/prisma.server";
import * as XLSX from "xlsx";

const VALID_LAYOUTS = ["MARQUEE","FULLSCREEN","FILMSTRIP","MOSAIC","CAROUSEL","LOGOBAND"] as const;
type Layout = typeof VALID_LAYOUTS[number];

function normalizeLayout(raw: string): Layout {
  const map: Record<string, Layout> = {
    marquee: "MARQUEE", fullscreen: "FULLSCREEN", filmstrip: "FILMSTRIP",
    mosaic: "MOSAIC", carousel: "CAROUSEL", logoband: "LOGOBAND",
    "logo band": "LOGOBAND", "film strip": "FILMSTRIP", hero: "FULLSCREEN",
  };
  return map[raw?.toLowerCase?.().trim()] ?? "FULLSCREEN";
}

export async function POST(req: NextRequest) {
  const { session } = await authenticate.admin(req);

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const wb = XLSX.read(buffer, { type: "buffer" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: "" });

  if (!rows.length) return NextResponse.json({ error: "File is empty" }, { status: 400 });

  // Group rows by slideshow_name
  const groups: Record<string, { layout: Layout; slides: typeof rows }> = {};
  for (const row of rows) {
    const name = (row.slideshow_name || row["Slideshow Name"] || "Imported").trim();
    if (!groups[name]) groups[name] = { layout: normalizeLayout(row.layout || ""), slides: [] };
    groups[name].slides.push(row);
  }

  let created = 0;
  let updated = 0;

  await prisma.$transaction(async (tx) => {
    for (const [name, { layout, slides }] of Object.entries(groups)) {
      const existing = await tx.slideshow.findFirst({
        where: { shop: session.shop, name: { equals: name, mode: "insensitive" } },
      });

      let slideshowId: string;

      if (existing) {
        slideshowId = existing.id;
        updated++;
      } else {
        const ss = await tx.slideshow.create({
          data: { shop: session.shop, name, layout, status: "DRAFT", settings: {} },
        });
        slideshowId = ss.id;
        created++;
      }

      // Get current max order for appending
      const maxSlide = await tx.slide.findFirst({
        where: { slideshowId },
        orderBy: { order: "desc" },
      });
      let order = (maxSlide?.order ?? 0) + 1;

      for (const row of slides) {
        await tx.slide.create({
          data: {
            slideshowId,
            order: parseInt(row.order || String(order)) || order,
            imageUrl: row.image_url || row["Image URL"] || null,
            link: row.link || row["Link"] || null,
            alt: row.alt_text || row["Alt Text"] || null,
            caption: row.caption || row["Caption"] || null,
            adjustments: {},
          },
        });
        order++;
      }
    }
  });

  return NextResponse.json({
    created,
    updated,
    totalRows: rows.length,
    slideshows: Object.keys(groups).length,
  });
}
