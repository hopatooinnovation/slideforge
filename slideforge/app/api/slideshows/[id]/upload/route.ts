// app/api/slideshows/[id]/upload/route.ts
// Uploads an image to Shopify's Files API and returns the CDN URL

import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/shopify.server";
import { prisma } from "@/lib/prisma.server";

type Params = { params: { id: string } };

const STAGE_UPLOAD_MUTATION = `
  mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters { name value }
      }
      userErrors { field message }
    }
  }
`;

const FILE_CREATE_MUTATION = `
  mutation fileCreate($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        ... on MediaImage {
          id
          image { url }
        }
      }
      userErrors { field message }
    }
  }
`;

export async function POST(req: NextRequest, { params }: Params) {
  const { session, admin } = await authenticate.admin(req);

  // Verify ownership
  const ss = await prisma.slideshow.findFirst({ where: { id: params.id, shop: session.shop } });
  if (!ss) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  try {
    // Step 1: Request a staged upload URL from Shopify
    const stageRes = await admin.graphql(STAGE_UPLOAD_MUTATION, {
      variables: {
        input: [{
          resource: "IMAGE",
          filename: file.name,
          mimeType: file.type,
          httpMethod: "POST",
          fileSize: String(buffer.byteLength),
        }],
      },
    });

    const stageData = await stageRes.json();
    const target = stageData.data.stagedUploadsCreate.stagedTargets[0];
    if (!target) throw new Error("Failed to get upload URL from Shopify");

    // Step 2: Upload file to Shopify's S3 bucket
    const uploadForm = new FormData();
    target.parameters.forEach(({ name, value }: { name: string; value: string }) => {
      uploadForm.append(name, value);
    });
    uploadForm.append("file", new Blob([buffer], { type: file.type }), file.name);

    const uploadRes = await fetch(target.url, { method: "POST", body: uploadForm });
    if (!uploadRes.ok) throw new Error("S3 upload failed");

    // Step 3: Register the file with Shopify Files API
    const fileRes = await admin.graphql(FILE_CREATE_MUTATION, {
      variables: {
        files: [{ originalSource: target.resourceUrl, contentType: "IMAGE" }],
      },
    });

    const fileData = await fileRes.json();
    const created = fileData.data.fileCreate.files[0];
    const cdnUrl = created?.image?.url;

    return NextResponse.json({ url: cdnUrl, shopifyFileId: created?.id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Upload failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
