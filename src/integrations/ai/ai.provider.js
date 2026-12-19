const { getEnv } = require("../../config/env");
const ApiError = require("../../utils/ApiError");

let customProviderAdapter = null;

function setAiProviderAdapter(adapter) {
  customProviderAdapter = adapter;
}

async function generateGeminiReply({ apiKey, model, systemInstruction, prompt }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 600,
      },
    }),
  });

  if (!res.ok) {
    throw new ApiError(
      502,
      `AI provider request failed with status ${res.status}`,
      "AI_PROVIDER_ERROR"
    );
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text)
    .filter(Boolean)
    .join("\n");

  if (!text) {
    throw new ApiError(502, "AI provider returned an empty response", "AI_EMPTY_RESPONSE");
  }

  return text;
}

async function generateOpenAiReply({ apiKey, model, systemInstruction, prompt }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new ApiError(
      502,
      `AI provider request failed with status ${res.status}`,
      "AI_PROVIDER_ERROR"
    );
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new ApiError(502, "AI provider returned an empty response", "AI_EMPTY_RESPONSE");
  }

  return text;
}

async function generateGroundedResponse({ systemInstruction, prompt }) {
  const env = getEnv();

  if (customProviderAdapter) {
    const reply = await customProviderAdapter({
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      systemInstruction,
      prompt,
    });
    return {
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      reply,
    };
  }

  if (env.AI_PROVIDER === "none" || !env.AI_API_KEY) {
    throw new ApiError(
      503,
      "AI provider is not configured. Set AI_PROVIDER and AI_API_KEY in environment variables.",
      "AI_PROVIDER_NOT_CONFIGURED"
    );
  }

  let reply;
  if (env.AI_PROVIDER === "gemini") {
    reply = await generateGeminiReply({
      apiKey: env.AI_API_KEY,
      model: env.AI_MODEL,
      systemInstruction,
      prompt,
    });
  } else if (env.AI_PROVIDER === "openai") {
    reply = await generateOpenAiReply({
      apiKey: env.AI_API_KEY,
      model: env.AI_MODEL,
      systemInstruction,
      prompt,
    });
  } else {
    throw new ApiError(
      503,
      `Unsupported AI provider "${env.AI_PROVIDER}"`,
      "AI_PROVIDER_UNSUPPORTED"
    );
  }

  return {
    provider: env.AI_PROVIDER,
    model: env.AI_MODEL,
    reply,
  };
}

module.exports = {
  generateGroundedResponse,
  setAiProviderAdapter,
};
