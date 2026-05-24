"use client";

import React, { useState, useEffect } from "react";
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";
import { Edit2, Save, X, Eye, FileText } from "lucide-react";

interface DocViewerProps {
  name: string;
  content: string;
  onSave: (name: string, content: string) => Promise<void>;
  onNavigate: (name: string) => void;
}

export default function DocViewer({ name, content, onSave, onNavigate }: DocViewerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedContent, setEditedContent] = useState(content);
  const [renderedHtml, setRenderedHtml] = useState("");
  const [metadata, setMetadata] = useState<{
    category?: string;
    lastUpdated?: string;
    sources: string[];
  }>({ sources: [] });

  // Update editedContent when source content changes
  useEffect(() => {
    setEditedContent(content);
    setIsEditing(false);
  }, [content]);

  // Parse Metadata & Markdown
  useEffect(() => {
    // 1. Parse metadata header blocks
    // Format:
    // > Category: [value]
    // > Last Updated: [value]
    // > Sources: [[Source1]], [[Source2]]
    const lines = content.split("\n");
    let category = undefined;
    let lastUpdated = undefined;
    const sources: string[] = [];

    const categoryMatch = content.match(/>\s*Category:\s*(.*)/i);
    const updatedMatch = content.match(/>\s*Last Updated:\s*(.*)/i);
    const sourcesMatch = content.match(/>\s*Sources:\s*(.*)/i);

    if (categoryMatch) category = categoryMatch[1].trim();
    if (updatedMatch) lastUpdated = updatedMatch[1].trim();
    if (sourcesMatch) {
      const srcText = sourcesMatch[1].trim();
      const linkRegex = /\[\[([^\]]+)\]\]/g;
      let match;
      while ((match = linkRegex.exec(srcText)) !== null) {
        sources.push(match[1].trim());
      }
    }

    setMetadata({ category, lastUpdated, sources });

    // 2. Pre-process Wiki Links [[PageName]] or [[PageName|Label]]
    // Avoid interfering with code blocks. Since we are doing a quick replace, let's substitute
    let parsedMarkdown = content;
    parsedMarkdown = parsedMarkdown.replace(
      /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,
      (match, targetPage, label) => {
        const page = targetPage.trim();
        const display = label ? label.trim() : page;
        
        // If it looks like a source filename (txt/pdf/md), style it as source
        const isSource = page.toLowerCase().endsWith(".pdf") || page.toLowerCase().endsWith(".txt") || page.toLowerCase().endsWith(".md");
        const className = isSource ? "wiki-link source-ref" : "wiki-link";

        return `<a class="${className}" data-page="${page}" href="#">${display}</a>`;
      }
    );

    // 3. Compile Markdown to HTML
    try {
      const html = marked.parse(parsedMarkdown) as string;
      const sanitized = DOMPurify.sanitize(html, {
        ADD_ATTR: ["data-page", "class"]
      });
      setRenderedHtml(sanitized);
    } catch (e) {
      console.error("Failed to parse markdown", e);
      setRenderedHtml(`<p style="color:red">Failed to render markdown content.</p><pre>${content}</pre>`);
    }
  }, [content]);

  // Intercept click events to handle wiki link navigation
  const handleHtmlClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const anchor = target.closest("a");
    if (anchor && anchor.classList.contains("wiki-link")) {
      e.preventDefault();
      const page = anchor.getAttribute("data-page");
      if (page) {
        onNavigate(page);
      }
    }
  };

  const handleSaveClick = async () => {
    await onSave(name, editedContent);
    setIsEditing(false);
  };

  return (
    <div className="doc-viewer">
      <div className="doc-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileText size={18} className="logo-text" style={{ background: "none", WebkitTextFillColor: "unset" }} />
            <span className="doc-title">{name}</span>
          </div>
          {metadata.category && (
            <span className="severity-tag severity-low" style={{ marginTop: 4, display: "inline-block" }}>
              {metadata.category}
            </span>
          )}
        </div>
        <div className="doc-actions">
          {isEditing ? (
            <>
              <button className="btn btn-secondary" onClick={() => setIsEditing(false)}>
                <X size={14} /> Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveClick}>
                <Save size={14} /> Save
              </button>
            </>
          ) : (
            <button className="btn btn-secondary" onClick={() => setIsEditing(true)}>
              <Edit2 size={14} /> Edit
            </button>
          )}
        </div>
      </div>

      {isEditing ? (
        <div style={{ flexGrow: 1, padding: "20px 24px", display: "flex", flexDirection: "column" }}>
          <textarea
            className="input-field"
            style={{
              flexGrow: 1,
              fontFamily: "var(--font-mono)",
              fontSize: "13px",
              resize: "none",
              padding: "16px",
              backgroundColor: "rgba(0,0,0,0.25)"
            }}
            value={editedContent}
            onChange={(e) => setEditedContent(e.target.value)}
          />
        </div>
      ) : (
        <div className="doc-body-container" style={{ flexGrow: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {metadata.sources.length > 0 && (
            <div style={{ padding: "16px 40px 0 40px", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "hsl(var(--text-muted))" }}>Sources:</span>
              {metadata.sources.map((src) => (
                <span
                  key={src}
                  className="tag"
                  style={{ cursor: "pointer" }}
                  onClick={() => onNavigate(src)}
                >
                  📄 {src}
                </span>
              ))}
            </div>
          )}
          <div
            className="doc-body"
            onClick={handleHtmlClick}
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        </div>
      )}
    </div>
  );
}
