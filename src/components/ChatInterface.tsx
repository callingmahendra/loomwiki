"use client";

import React, { useState, useRef, useEffect } from "react";
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";
import { Send, Sparkles, Loader2, Save, FileText } from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content: string;
  steps?: string[];
  retrievedPages?: string[];
}

interface ChatInterfaceProps {
  onNavigate: (name: string) => void;
  onSaveSynthesis: (title: string, content: string) => Promise<void>;
}

export default function ChatInterface({ onNavigate, onSaveSynthesis }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hello! Ask me any question against the wiki. I will search the index, read the relevant pages, and synthesize an answer with citations."
    }
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [currentSteps, setCurrentSteps] = useState<string[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Auto scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, currentSteps]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userQuery = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userQuery }]);
    setIsLoading(true);
    setCurrentSteps(["🔍 Searching wiki index..."]);

    try {
      // Small delay to show step 1
      await new Promise(r => setTimeout(r, 800));

      // Trigger query API
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: userQuery }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed");

      setCurrentSteps(prev => [
        ...prev,
        data.retrievedPages && data.retrievedPages.length > 0
          ? `📄 Retrieved: ${data.retrievedPages.join(", ")}`
          : "📄 No specific matching pages found. Using general index.",
        "✍️ Synthesizing response..."
      ]);

      await new Promise(r => setTimeout(r, 600));

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: data.answer,
          steps: [
            "🔍 Searched wiki index",
            ...(data.retrievedPages && data.retrievedPages.length > 0
              ? [`📄 Retrieved: ${data.retrievedPages.join(", ")}`]
              : ["📄 Used index catalog"]),
            "✍️ Synthesized response"
          ],
          retrievedPages: data.retrievedPages
        }
      ]);
    } catch (err: any) {
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: `❌ Error: ${err.message}` }
      ]);
    } finally {
      setIsLoading(false);
      setCurrentSteps([]);
    }
  };

  const handleSaveAsPage = async (msg: Message) => {
    const rawTitle = prompt("Enter a page name to save this synthesis (e.g. LLMWikiSynthesis):");
    if (!rawTitle) return;

    // Sanitize to PascalCase
    const title = rawTitle
      .replace(/[^a-zA-Z0-9\s-_]/g, "")
      .split(/[\s-_]+/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join("");

    if (!title) {
      alert("Invalid page name.");
      return;
    }

    const dateStr = new Date().toISOString().split("T")[0];
    const pageContent = `# ${rawTitle}

> Category: Synthesis
> Last Updated: ${dateStr}
> Sources: ${msg.retrievedPages?.map(p => `[[${p}]]`).join(", ") || "None"}

${msg.content}
`;

    try {
      await onSaveSynthesis(title, pageContent);
      alert(`Saved synthesis to page [[${title}]]!`);
    } catch (e: any) {
      alert(`Failed to save: ${e.message}`);
    }
  };

  // Helper to render wiki links inside assistant markdown answers
  const renderMessageContent = (msg: Message) => {
    let text = msg.content;
    
    // Parse wiki links before marked compiling
    text = text.replace(
      /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,
      (match, targetPage, label) => {
        const page = targetPage.trim();
        const display = label ? label.trim() : page;
        return `<a class="wiki-link" data-page="${page}" href="#">${display}</a>`;
      }
    );

    try {
      const html = marked.parse(text) as string;
      const sanitized = DOMPurify.sanitize(html, {
        ADD_ATTR: ["data-page", "class"]
      });
      return (
        <div
          dangerouslySetInnerHTML={{ __html: sanitized }}
          onClick={(e) => {
            const target = e.target as HTMLElement;
            const anchor = target.closest("a");
            if (anchor && anchor.classList.contains("wiki-link")) {
              e.preventDefault();
              const page = anchor.getAttribute("data-page");
              if (page) onNavigate(page);
            }
          }}
        />
      );
    } catch {
      return <p>{msg.content}</p>;
    }
  };

  return (
    <div className="chat-container">
      <div className="chat-history">
        {messages.map((msg, i) => (
          <div key={i} className={`chat-message ${msg.role}`}>
            {msg.steps && msg.steps.length > 0 && (
              <div className="chat-steps">
                {msg.steps.map((s, idx) => (
                  <div key={idx} className="chat-step-item">
                    <Sparkles size={10} style={{ color: "hsl(var(--accent-cyan))" }} />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ wordBreak: "break-word" }}>
              {renderMessageContent(msg)}
            </div>
            {msg.role === "assistant" && i > 0 && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                <button
                  className="btn btn-secondary"
                  style={{ padding: "4px 8px", fontSize: 11, gap: 4 }}
                  onClick={() => handleSaveAsPage(msg)}
                >
                  <Save size={12} /> Save to Wiki
                </button>
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="chat-message assistant">
            <div className="chat-steps">
              {currentSteps.map((step, idx) => (
                <div key={idx} className="chat-step-item">
                  {idx === currentSteps.length - 1 ? (
                    <Loader2 size={12} className="animate-spin" style={{ color: "hsl(var(--accent-purple))" }} />
                  ) : (
                    <Sparkles size={10} style={{ color: "hsl(var(--accent-cyan))" }} />
                  )}
                  <span>{step}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "hsl(var(--text-muted))" }}>
              <Loader2 size={14} className="animate-spin" />
              <span>Thinking...</span>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="chat-input-area">
        <input
          type="text"
          className="input-field"
          placeholder="Ask a question against your wiki..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
        />
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
