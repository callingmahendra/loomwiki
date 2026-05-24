import { NextRequest, NextResponse } from "next/server";
import {
  parseSourceContent,
  getSchema,
  getWikiPageContent,
  saveWikiPage,
  logWikiActivity,
  getWikiPages
} from "@/lib/wikiManager";
import { callLLM } from "@/lib/llmClient";

export async function POST(req: NextRequest) {
  try {
    const { filename } = await req.json();
    if (!filename) {
      return NextResponse.json({ error: "Missing filename" }, { status: 400 });
    }

    // 1. Read source content
    let rawText = "";
    try {
      rawText = await parseSourceContent(filename);
    } catch (e: any) {
      return NextResponse.json({ error: `Failed to parse source: ${e.message}` }, { status: 404 });
    }

    // 2. Read schema, current index, and list of existing wiki pages
    const schema = getSchema();
    let indexContent = "";
    try {
      indexContent = getWikiPageContent("index");
    } catch {
      indexContent = "# Wiki Index\n";
    }

    const rawPages = getWikiPages();
    const existingPagesData = rawPages.map(p => {
      try {
        const content = getWikiPageContent(p.name);
        return { name: p.name, content };
      } catch {
        return { name: p.name, content: "" };
      }
    });

    const existingPagesStr = existingPagesData
      .map(p => `PAGE: [[${p.name}]]\nCONTENT:\n${p.content}\n---`)
      .join("\n\n");

    // 3. Construct LLM prompt
    const systemPrompt = `You are the LoomWiki manager. Your task is to ingest a new source document and update the wiki.
You must strictly follow the wiki schema and conventions.

SCHEMA CONVENTIONS:
${schema}

EXISTING WIKI PAGES (WITH CURRENT CONTENT):
${existingPagesStr || "None yet."}

CURRENT INDEX:
\`\`\`markdown
${indexContent}
\`\`\`

INSTRUCTIONS:
Read the raw content of the new source file named "${filename}".
Identify key concepts, entities, facts, and updates.
Determine which wiki pages should be created or updated. Follow PascalCase for page filenames (alphanumeric, no spaces, e.g. "QuantumComputing").
For each page, write the full markdown content. Start with the category header block:
\`\`\`markdown
# Page Title

> Category: [Concept / Entity / Synthesis / Event / Person]
> Last Updated: YYYY-MM-DD
> Sources: [[${filename}]]
\`\`\`
If you update an existing page, you MUST preserve its existing content while integrating the new information, updating the "Last Updated" date, and adding [[${filename}]] to its Sources list. Do NOT overwrite or discard any pre-existing facts or sections; merge them carefully. If the new source contradicts existing wiki content, explicitly note it.

Update the Index. Ensure any new pages are listed in the appropriate category of the index with a one-line summary.
Provide a detail text for the chronological log.

You MUST respond in JSON format matching this schema:
{
  "pagesToCreateOrUpdate": [
    {
      "pageName": "PascalCasePageName",
      "title": "Page Title",
      "category": "Concept | Entity | Synthesis | Event | Person",
      "content": "Full markdown content of the page"
    }
  ],
  "logEntryDetail": "Ingested ${filename} - [Brief description of what was created/updated]",
  "updatedIndexContent": "Full updated markdown content of index.md"
}
`;

    const userPrompt = `SOURCE FILENAME: ${filename}
SOURCE CONTENT:
---
${rawText}
---

Please process this source document and return the updates in the specified JSON format.`;

    const IngestResponseSchema = {
      type: "OBJECT",
      properties: {
        pagesToCreateOrUpdate: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              pageName: { type: "STRING" },
              title: { type: "STRING" },
              category: { type: "STRING" },
              content: { type: "STRING" }
            },
            required: ["pageName", "title", "category", "content"]
          }
        },
        logEntryDetail: { type: "STRING" },
        updatedIndexContent: { type: "STRING" }
      },
      required: ["pagesToCreateOrUpdate", "logEntryDetail", "updatedIndexContent"]
    };

    // 4. Call LLM
    const llmResponse = await callLLM({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      responseSchema: IngestResponseSchema
    });

    console.log("=== INGEST LLM RESPONSE ===");
    console.log(llmResponse.slice(0, 1000) + "\n...\n" + llmResponse.slice(-1000));
    console.log("===========================");

    // 5. Parse response
    let result;
    try {
      result = JSON.parse(llmResponse.trim());
    } catch (e) {
      // In case of parsing errors, try to extract json
      const jsonMatch = llmResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        result = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error(`LLM did not return valid JSON. Response was: ${llmResponse}`);
      }
    }

    console.log("=== INGEST PARSED RESULT ===");
    console.log("pagesToCreateOrUpdate count:", result.pagesToCreateOrUpdate?.length);
    console.log("updatedIndexContent length:", result.updatedIndexContent?.length);
    console.log("logEntryDetail:", result.logEntryDetail);
    console.log("============================");

    // 6. Apply updates to disk
    if (result.pagesToCreateOrUpdate && Array.isArray(result.pagesToCreateOrUpdate)) {
      for (const page of result.pagesToCreateOrUpdate) {
        if (page.pageName && page.content) {
          saveWikiPage(page.pageName, page.content);
        }
      }
    }

    if (result.updatedIndexContent) {
      saveWikiPage("index", result.updatedIndexContent);
    }

    const logMsg = result.logEntryDetail || `Ingested ${filename}`;
    logWikiActivity("ingest", logMsg);

    return NextResponse.json({
      success: true,
      logMsg,
      pagesTouched: result.pagesToCreateOrUpdate?.map((p: any) => p.pageName) || []
    });

  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
