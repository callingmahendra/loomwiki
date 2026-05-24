import { NextRequest, NextResponse } from "next/server";
import {
  getSources,
  getWikiPages,
  getWikiPageContent,
  saveWikiPage,
  deleteWikiPage,
  saveSource,
  deleteSource,
  getSchema,
  saveSchema,
  getConfig,
  saveConfig
} from "@/lib/wikiManager";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const name = searchParams.get("name");

    if (type === "sources") {
      return NextResponse.json({ sources: getSources() });
    }

    if (type === "wiki") {
      if (name) {
        try {
          const content = getWikiPageContent(name);
          return NextResponse.json({ name, content });
        } catch (e: any) {
          const isTraversal = e.message?.includes("path traversal");
          return NextResponse.json({ error: e.message }, { status: isTraversal ? 400 : 404 });
        }
      }
      
      // Batch fetch: fetch all wiki pages and load their contents
      const rawPages = getWikiPages();
      const pages = rawPages.map(p => {
        try {
          return {
            ...p,
            content: getWikiPageContent(p.name)
          };
        } catch {
          return { ...p, content: "" };
        }
      });
      return NextResponse.json({ pages });
    }

    if (type === "schema") {
      return NextResponse.json({ schema: getSchema() });
    }

    if (type === "config") {
      return NextResponse.json({ config: getConfig() });
    }

    return NextResponse.json({ error: "Invalid type parameter" }, { status: 400 });
  } catch (err: any) {
    const isTraversal = err.message?.includes("path traversal");
    return NextResponse.json({ error: err.message }, { status: isTraversal ? 400 : 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File;
      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      saveSource(file.name, buffer);
      return NextResponse.json({ success: true, filename: file.name });
    }

    // JSON parsing
    const body = await req.json();
    const { type, name, content, config } = body;

    if (type === "wiki") {
      if (!name || content === undefined) {
        return NextResponse.json({ error: "Missing name or content" }, { status: 400 });
      }
      saveWikiPage(name, content);
      return NextResponse.json({ success: true });
    }

    if (type === "schema") {
      if (content === undefined) {
        return NextResponse.json({ error: "Missing content" }, { status: 400 });
      }
      saveSchema(content);
      return NextResponse.json({ success: true });
    }

    if (type === "config") {
      if (!config) {
        return NextResponse.json({ error: "Missing config object" }, { status: 400 });
      }
      saveConfig(config);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  } catch (err: any) {
    const isTraversal = err.message?.includes("path traversal");
    return NextResponse.json({ error: err.message }, { status: isTraversal ? 400 : 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const name = searchParams.get("name");

    if (!name) {
      return NextResponse.json({ error: "Missing name parameter" }, { status: 400 });
    }

    if (type === "sources") {
      deleteSource(name);
      return NextResponse.json({ success: true });
    }

    if (type === "wiki") {
      deleteWikiPage(name);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid type parameter" }, { status: 400 });
  } catch (err: any) {
    const isTraversal = err.message?.includes("path traversal");
    return NextResponse.json({ error: err.message }, { status: isTraversal ? 400 : 500 });
  }
}
