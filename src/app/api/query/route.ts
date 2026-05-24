import { NextRequest, NextResponse } from "next/server";
import { getWikiPageContent, getSchema } from "@/lib/wikiManager";
import { callLLM } from "@/lib/llmClient";

export async function POST(req: NextRequest) {
  try {
    const { query } = await req.json();
    if (!query) {
      return NextResponse.json({ error: "Missing query" }, { status: 400 });
    }

    // 1. Get index content
    let indexContent = "";
    try {
      indexContent = getWikiPageContent("index");
    } catch {
      indexContent = "# Wiki Index\n";
    }

    const schema = getSchema();

    // 2. LLM Step 1: Identify relevant wiki pages
    const selectSystemPrompt = `You are a helpful assistant managing a personal knowledge wiki.
Your job is to read the index of the wiki and identify which pages are highly relevant to answering the user's query.

CURRENT INDEX:
\`\`\`markdown
${indexContent}
\`\`\`

USER QUERY: "${query}"

Return a JSON array containing the exact page names (as linked in the index, e.g. "ArtificialIntelligence" or "TolkienGateway") that should be retrieved to answer this query.
If no pages are relevant, return an empty array [].

You MUST respond in JSON format matching this schema:
{
  "relevantPages": ["PageName1", "PageName2"]
}
`;

    const selectUserPrompt = `Identify the relevant pages for the query: "${query}"`;

    const QueryResponseSchema = {
      type: "OBJECT",
      properties: {
        relevantPages: {
          type: "ARRAY",
          items: { type: "STRING" }
        }
      },
      required: ["relevantPages"]
    };

    let relevantPages: string[] = [];
    try {
      const response = await callLLM({
        systemPrompt: selectSystemPrompt,
        userPrompt: selectUserPrompt,
        jsonMode: true,
        responseSchema: QueryResponseSchema
      });

      const parsed = JSON.parse(response.trim());
      relevantPages = parsed.relevantPages || [];
    } catch (err) {
      // Fallback: search for keywords in index
      console.error("Step 1 LLM failed or JSON parse error:", err);
      // We can fallback to empty or try regex parsing
    }

    // 3. Read relevant pages content
    const retrievedPages: { name: string; content: string }[] = [];
    for (const pageName of relevantPages) {
      try {
        const content = getWikiPageContent(pageName);
        retrievedPages.push({ name: pageName, content });
      } catch {
        // Skip if page doesn't exist
      }
    }

    // Always include index as context in case it contains small notes
    retrievedPages.push({ name: "Index", content: indexContent });

    // 4. LLM Step 2: Synthesize answer
    const contextStr = retrievedPages.map(p => `PAGE: [[${p.name}]]\nCONTENT:\n${p.content}\n---`).join("\n\n");

    const synthesizeSystemPrompt = `You are LoomWiki, an AI assistant answering queries using a personal knowledge base.
You must synthesize a comprehensive, accurate answer to the user's query based ONLY on the provided wiki page contents.

WIKI SCHEMA RULES:
${schema}

RETRIEVED WIKI CONTEXT:
${contextStr}

INSTRUCTIONS:
- Answer the user's query clearly and thoroughly using the provided context.
- Cite the source pages using double brackets, e.g. [[PageName]] whenever referencing information from a page.
- Do not make up facts or links. If the retrieved pages do not contain enough information, state what is missing.
- If appropriate, use markdown lists or comparison tables to organize the answer.
`;

    const answer = await callLLM({
      systemPrompt: synthesizeSystemPrompt,
      userPrompt: query,
      jsonMode: false
    });

    return NextResponse.json({
      success: true,
      answer,
      retrievedPages: relevantPages
    });

  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
