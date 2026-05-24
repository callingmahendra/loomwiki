import { getConfig } from "./wikiManager";

export interface LLMRequestParams {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  responseSchema?: any;
}

function normalizeModelName(provider: string, model: string): string {
  const clean = model.trim().toLowerCase();
  
  if (provider === "gemini") {
    // Check known models first
    if (clean.includes("gemini") && clean.includes("3.5") && clean.includes("flash")) {
      return "gemini-3.5-flash";
    }
    if (clean.includes("gemini") && clean.includes("3.1") && clean.includes("pro")) {
      return "gemini-3.1-pro-preview";
    }
    if (clean.includes("gemini") && clean.includes("2.5") && clean.includes("flash")) {
      return "gemini-2.5-flash";
    }
    if (clean.includes("gemini") && clean.includes("2.5") && clean.includes("pro")) {
      return "gemini-2.5-pro";
    }
    if (clean.includes("gemini") && clean.includes("1.5") && clean.includes("flash")) {
      return "gemini-1.5-flash";
    }
    if (clean.includes("gemini") && clean.includes("1.5") && clean.includes("pro")) {
      return "gemini-1.5-pro";
    }
    
    // Default sanitization
    return clean
      .replace(/\s+/g, "-")            // spaces to hyphens
      .replace(/[^a-z0-9\.\-]/g, "")   // remove parentheses etc.
      .replace(/-+/g, "-")             // collapse multiple hyphens
      .replace(/^-|-$/g, "");          // trim leading/trailing hyphens
  }
  
  return model;
}

async function fetchWithRetry(url: string, options: RequestInit, retries = 3, delay = 1500): Promise<Response> {
  const response = await fetch(url, options);
  if (!response.ok) {
    if ((response.status === 503 || response.status === 429) && retries > 0) {
      console.warn(`Transient API error (${response.status}). Retrying in ${delay}ms... (${retries} retries left)`);
      await new Promise(r => setTimeout(r, delay));
      return fetchWithRetry(url, options, retries - 1, delay * 2);
    }
  }
  return response;
}

export async function callLLM({ systemPrompt, userPrompt, jsonMode = false, responseSchema }: LLMRequestParams): Promise<string> {
  const config = getConfig();
  const apiKey = config.apiKey || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || "";
  const provider = config.llmProvider;
  const rawModel = config.model;
  const model = normalizeModelName(provider, rawModel);

  if (!apiKey) {
    throw new Error(`API key is missing for provider ${provider}. Please configure it in Settings.`);
  }

  if (provider === "gemini") {
    // Determine api endpoint. We support models like gemini-2.5-flash, gemini-2.5-pro, etc.
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    
    const requestBody: any = {
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }]
        }
      ]
    };

    if (jsonMode) {
      requestBody.generationConfig = {
        responseMimeType: "application/json"
      };
      if (responseSchema) {
        requestBody.generationConfig.responseSchema = responseSchema;
      }
    }

    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API Error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidateText) {
      throw new Error(`Invalid response from Gemini API: ${JSON.stringify(data)}`);
    }
    return candidateText;

  } else if (provider === "openai") {
    const url = config.baseUrl || "https://api.openai.com/v1/chat/completions";
    
    const requestBody: any = {
      model: model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ]
    };

    if (jsonMode) {
      requestBody.response_format = { type: "json_object" };
    }

    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OpenAI API Error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`Invalid response from OpenAI API: ${JSON.stringify(data)}`);
    }
    return content;

  } else if (provider === "anthropic") {
    const url = "https://api.anthropic.com/v1/messages";
    
    const requestBody: any = {
      model: model,
      max_tokens: 4000,
      system: systemPrompt,
      messages: [
        { role: "user", content: userPrompt }
      ]
    };

    // Anthropic doesn't have a strict JSON mode flag in API, we ask for it in system prompt.
    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic API Error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const content = data.content?.[0]?.text;
    if (!content) {
      throw new Error(`Invalid response from Anthropic API: ${JSON.stringify(data)}`);
    }
    return content;

  } else if (provider === "ollama") {
    const url = `${config.baseUrl || "http://127.0.0.1:11434"}/api/chat`;
    
    const requestBody: any = {
      model: model,
      messages: [
        { role: "system", content: systemPrompt },
        roleName(jsonMode, userPrompt)
      ],
      stream: false
    };

    if (jsonMode) {
      requestBody.format = "json";
    }

    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Ollama API Error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const content = data.message?.content;
    if (!content) {
      throw new Error(`Invalid response from Ollama API: ${JSON.stringify(data)}`);
    }
    return content;
  } else {
    throw new Error(`Unsupported LLM provider: ${provider}`);
  }
}

function roleName(jsonMode: boolean, prompt: string) {
  return { role: "user", content: jsonMode ? `${prompt}\nRespond in pure JSON.` : prompt };
}
