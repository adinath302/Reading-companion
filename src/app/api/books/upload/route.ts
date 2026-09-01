import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { getStorage } from "@/lib/storage";
import { limitsEnv } from "@/lib/env";
import { toApiErrorBody } from "@/lib/errors";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Please sign in" } },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const title = (formData.get("title") as string)?.trim();
    const author = (formData.get("author") as string)?.trim();

    if (!file) {
      return NextResponse.json(
        { error: { code: "validation_failed", message: "No file provided" } },
        { status: 422 },
      );
    }

    // Validate file type
    if (file.type !== "application/pdf") {
      return NextResponse.json(
        { error: { code: "unsupported_media_type", message: "Only PDF files are supported" } },
        { status: 415 },
      );
    }

    // Validate file size
    const maxBytes = limitsEnv().MAX_UPLOAD_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: {
            code: "payload_too_large",
            message: `File is too large. Maximum size is ${Math.round(maxBytes / 1024 / 1024)}MB.`,
          },
        },
        { status: 413 },
      );
    }

    // Create book record
    const book = await prisma.book.create({
      data: {
        userId: session.user.id,
        title: title || file.name.replace(/\.pdf$/i, ""),
        author: author || null,
        sourceType: "uploaded_pdf",
        fileType: "pdf",
        fileBytes: file.size,
        status: "pending",
      },
    });

    // Upload file to storage
    const storage = getStorage();
    const ext = file.name.split(".").pop() ?? "pdf";
    const fileKey = `books/${session.user.id}/${book.id}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    await storage.upload(fileKey, buffer);

    // Update book with file key
    await prisma.book.update({
      where: { id: book.id },
      data: { fileKey },
    });

    // Create a job for background processing
    await prisma.job.create({
      data: {
        type: "process_book",
        payload: JSON.stringify({ bookId: book.id }),
      },
    });

    return NextResponse.json({ book }, { status: 201 });
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
