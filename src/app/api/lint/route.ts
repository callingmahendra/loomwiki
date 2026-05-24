import { NextRequest, NextResponse } from "next/server";
import { getWikiPages, getWikiPageContent } from "@/lib/wikiManager";
import { callLLM } from "@/lib/llmClient";

export async function POST(req: NextRequest) {
  try {
    const pages = getWikiPages();
    const pageNames = pages.map(p => p.name);

    const deadLinks: { from: string; to: string }[] = [];
    const inboundCount: { [key: string]: number } = {};
    pageNames.forEach(name => {
      inboundCount[name] = 0;
    });

    const pageContents: { [key: string]: string } = {};

    // 1. Read files and parse links (including special system files to count inbound links correctly)
    const filesToScan = [
      ...pages.map(p => ({ name: p.name, isSpecial: false })),
      { name: "index", isSpecial: true },
      { name: "log", isSpecial: true }
    ];

    for (const page of filesToScan) {
      let content = "";
      try {
        content = getWikiPageContent(page.name);
      } catch {
        continue;
      }

      if (!page.isSpecial) {
        pageContents[page.name] = content;
      }

      // Extract [[PageName]]
      const linkRegex = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g;
      let match;
      while ((match = linkRegex.exec(content)) !== null) {
        const linkTarget = match[1].trim();
        
        // Skip index, log, or files (sources) which might end in .txt/.pdf
        if (
          linkTarget === "index" ||
          linkTarget === "log" ||
          linkTarget === "Index" ||
          linkTarget === "Log" ||
          linkTarget.toLowerCase().endsWith(".pdf") ||
          linkTarget.toLowerCase().endsWith(".txt") ||
          linkTarget.toLowerCase().endsWith(".md")
        ) {
          continue;
        }

        // Check if page target exists in wiki
        const targetPageExists = pageNames.some(
          name => name.toLowerCase() === linkTarget.toLowerCase()
        );

        if (!targetPageExists) {
          deadLinks.push({ from: page.name, to: linkTarget });
        } else {
          // Increment inbound count for the matched page name
          const matchedName = pageNames.find(
            name => name.toLowerCase() === linkTarget.toLowerCase()
          );
          if (matchedName && matchedName !== page.name) {
            inboundCount[matchedName] = (inboundCount[matchedName] || 0) + 1;
          }
        }
      }
    }

    // 2. Identify orphans (0 inbound links, excluding index and log)
    const orphans = pageNames.filter(name => inboundCount[name] === 0);

    // 3. LLM semantic analysis for contradictions, stale claims, and gaps
    // Provide a compact representation of the wiki to avoid token overflow
    const wikiSummary = Object.entries(pageContents)
      .map(([name, content]) => {
        // Grab first 800 chars of content to summarize the page
        const snippet = content.length > 800 ? content.slice(0, 800) + "..." : content;
        return `PAGE: [[${name}]]\nCONTENT:\n${snippet}\n---`;
      })
      .join("\n\n");

    const systemPrompt = `You are a wiki auditor. Your job is to analyze the contents of this knowledge base and identify issues:
1. **Contradictions**: Logical conflicts or discrepancies between pages (e.g. Page A claims one thing, Page B claims another).
2. **Stale Claims**: Outdated information that has been superseded by newer details in other pages.
3. **Information Gaps / Stubs**: Key terms or concepts mentioned frequently but lacking their own wiki pages.

WIKI CONTENT:
${wikiSummary || "The wiki is empty."}

Review the content and generate a list of suggestions.
You MUST respond in JSON format matching this schema:
{
  "suggestions": [
    {
      "type": "contradiction | stale_claim | gap",
      "severity": "high | medium | low",
      "pages": ["PageName1", "PageName2"],
      "title": "Short title describing the issue",
      "description": "Detailed explanation of what the issue is, where it occurs, and how to fix it."
    }
  ]
}
`;

    const userPrompt = `Audit the wiki pages for semantic contradictions, stale claims, and knowledge gaps.`;

    const LintResponseSchema = {
      type: "OBJECT",
      properties: {
        suggestions: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              type: { type: "STRING" },
              severity: { type: "STRING" },
              pages: { type: "ARRAY", items: { type: "STRING" } },
              title: { type: "STRING" },
              description: { type: "STRING" }
            },
            required: ["type", "severity", "pages", "title", "description"]
          }
        }
      },
      required: ["suggestions"]
    };

    let suggestions: any[] = [];
    try {
      if (pageNames.length > 0) {
        const response = await callLLM({
          systemPrompt,
          userPrompt,
          jsonMode: true,
          responseSchema: LintResponseSchema
        });
        const parsed = JSON.parse(response.trim());
        suggestions = parsed.suggestions || [];
      }
    } catch (err) {
      console.error("Lint LLM failed or parsed incorrectly:", err);
      // Return empty suggestions, it is optional
    }

    return NextResponse.json({
      success: true,
      deadLinks,
      orphans,
      suggestions
    });

  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
