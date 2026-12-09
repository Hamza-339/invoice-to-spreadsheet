import Anthropic from "@anthropic-ai/sdk";
import type { RawFields } from "../reconciliation/types";
import type { ExtractionInput, ModelClient } from "./types";

// Default to the latest capable Haiku model id for vision, per the spec's implementation
// decisions - bump this when a newer Haiku ships.
const MODEL_ID = "claude-haiku-4-5-20251001";

const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

const TEXT_FIELD_SCHEMA = {
  type: "object",
  properties: {
    value: { type: ["string", "null"] },
    uncertain: { type: "boolean" },
  },
  required: ["value"],
};

const EXTRACT_TOOL: Anthropic.Tool = {
  name: "report_extraction",
  description:
    "Report the structured Fields read from an invoice or receipt Document, or report that the Document can't be read.",
  input_schema: {
    type: "object",
    properties: {
      readable: {
        type: "boolean",
        description:
          "false if the Document is unreadable, not an invoice/receipt, or not a supported file type",
      },
      vendor: TEXT_FIELD_SCHEMA,
      invoiceNumber: TEXT_FIELD_SCHEMA,
      date: TEXT_FIELD_SCHEMA,
      currency: TEXT_FIELD_SCHEMA,
      lineItems: {
        type: "array",
        items: {
          type: "object",
          properties: {
            description: TEXT_FIELD_SCHEMA,
            amount: TEXT_FIELD_SCHEMA,
          },
          required: ["description", "amount"],
        },
      },
      subtotal: TEXT_FIELD_SCHEMA,
      discount: TEXT_FIELD_SCHEMA,
      shipping: TEXT_FIELD_SCHEMA,
      tax: TEXT_FIELD_SCHEMA,
      total: TEXT_FIELD_SCHEMA,
    },
    required: [
      "readable",
      "vendor",
      "invoiceNumber",
      "date",
      "currency",
      "lineItems",
      "subtotal",
      "discount",
      "shipping",
      "tax",
      "total",
    ],
  },
};

// Stacking several "report value: null when unsure" instructions close together caused
// Haiku to null out whole real Documents (confirmed against live samples, not simulated) -
// it over-generalized the hedging advice from the Fields it was meant for to every other
// Field. Keep this prompt to one such instruction; do not add another "report null if
// uncertain/missing/doesn't show" paragraph for a new Field without re-testing on live Documents.
const SYSTEM_PROMPT = `You read one invoice or receipt Document and report its Fields exactly as printed on it.

Money fields (subtotal, discount, shipping, tax, total, and each line item's amount) are decimal
strings like "12.34", exactly as shown - never computed, inferred, or rounded by you. If the
Document doesn't state a value (e.g. no discount line), report value: null rather than guessing
or computing it from other Fields.

For any Field you can read but aren't fully confident about, report uncertain: true alongside
your best-effort value. If a Field is genuinely missing or illegible, report value: null.

If the Document is unreadable, is not an invoice or receipt, or is not a file you can process,
set readable: false and leave the other Fields as nulls.`;

interface RawExtractionToolInput {
  readable: boolean;
  vendor: RawFields["vendor"];
  invoiceNumber: RawFields["invoiceNumber"];
  date: RawFields["date"];
  currency: RawFields["currency"];
  lineItems: RawFields["lineItems"];
  subtotal: RawFields["subtotal"];
  discount: RawFields["discount"];
  shipping: RawFields["shipping"];
  tax: RawFields["tax"];
  total: RawFields["total"];
}

function toContentBlock(
  input: ExtractionInput,
): Anthropic.ImageBlockParam | Anthropic.DocumentBlockParam | null {
  const data = Buffer.from(input.data).toString("base64");

  if (SUPPORTED_IMAGE_TYPES.has(input.mimeType)) {
    return {
      type: "image",
      source: {
        type: "base64",
        media_type: input.mimeType as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
        data,
      },
    };
  }

  if (input.mimeType === "application/pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data },
    };
  }

  return null;
}

export function createHaikuModelClient(
  apiKey: string | undefined = process.env.ANTHROPIC_API_KEY,
): ModelClient {
  const client = new Anthropic({ apiKey });

  return {
    async extractFields(input: ExtractionInput): Promise<RawFields | null> {
      const documentBlock = toContentBlock(input);
      if (documentBlock === null) {
        return null;
      }

      const response = await client.messages.create({
        model: MODEL_ID,
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        tools: [EXTRACT_TOOL],
        tool_choice: { type: "tool", name: EXTRACT_TOOL.name },
        messages: [
          {
            role: "user",
            content: [documentBlock, { type: "text", text: "Extract this Document's Fields." }],
          },
        ],
      });

      const toolUse = response.content.find(
        (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
      );
      if (!toolUse) {
        return null;
      }

      const { readable, ...fields } = toolUse.input as RawExtractionToolInput;
      if (!readable) {
        return null;
      }

      return fields;
    },
  };
}
