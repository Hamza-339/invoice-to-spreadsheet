import { NextResponse } from "next/server";
import { extractDocument, ModelCallError } from "../../../domain/extraction/extract";
import { createHaikuModelClient } from "../../../domain/extraction/haikuModelClient";
import type { ModelClient } from "../../../domain/extraction/types";
import { validateDocument } from "../../../domain/extraction/validateDocument";

export const maxDuration = 60;

export function createExtractHandler(modelClient: ModelClient) {
  return async function POST(request: Request) {
    const formData = await request.formData();
    const files = formData.getAll("file");

    if (files.length !== 1 || !(files[0] instanceof File)) {
      return NextResponse.json(
        { error: 'Expected exactly one Document in the "file" field.' },
        { status: 400 },
      );
    }
    const file = files[0];

    const data = await file.arrayBuffer();

    const validation = await validateDocument({ mimeType: file.type, size: file.size, data });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    try {
      const outcome = await extractDocument(modelClient, { data, mimeType: file.type });
      return NextResponse.json(outcome);
    } catch (error) {
      if (!(error instanceof ModelCallError)) throw error;

      console.error("Extraction model call failed", error.cause);
      return NextResponse.json(
        { error: "The extraction service is temporarily unavailable. Please try again." },
        { status: 502 },
      );
    }
  };
}

export const POST = createExtractHandler(createHaikuModelClient());
