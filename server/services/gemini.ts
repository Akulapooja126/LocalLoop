import { GoogleGenAI } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env.ts';

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!client) {
    client = new GoogleGenAI({
      apiKey: env.geminiApiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 20000,
      },
    });
  }
  return client;
}

export class AiServiceError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 503, code = 'AI_UNAVAILABLE') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function mapGeminiError(err: unknown): AiServiceError {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return new AiServiceError(
      'The Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      502,
      'AI_AUTH_ERROR'
    );
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return new AiServiceError(
      'Gemini API quota is currently exhausted. Please try again shortly or review your quota settings.',
      429,
      'AI_RATE_LIMIT'
    );
  }
  if (/NOT_FOUND|404|no longer available/i.test(raw)) {
    return new AiServiceError(
      `Configured Gemini model "${env.aiModel}" was not found or is no longer available. Check AI_MODEL in your environment configuration.`,
      502,
      'AI_MODEL_NOT_FOUND'
    );
  }
  if (/503|high demand|UNAVAILABLE|timeout|timed out|abort/i.test(raw)) {
    return new AiServiceError(
      `Gemini model "${env.aiModel}" is temporarily unavailable due to high demand or timeout. Please try again shortly.`,
      503,
      'AI_HIGH_DEMAND'
    );
  }
  return new AiServiceError(
    `AI service is temporarily unavailable (${raw.slice(0, 120)}).`,
    502,
    'AI_REQUEST_FAILED'
  );
}

export async function generateProductDescription(params: {
  name: string;
  category: string;
  details: string;
}): Promise<string> {
  const ai = getClient();
  if (!ai) {
    throw new AiServiceError(
      'Gemini AI is not configured on this server. Add GEMINI_API_KEY in environment secrets to enable AI description generation.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  try {
    const interaction = await ai.interactions.create({
      model: env.aiModel,
      system_instruction:
        'You write clear, warm, honest product descriptions for independent neighborhood artisans on a local marketplace. Return 2-3 crisp sentences (45-85 words) highlighting material, craftsmanship, and practical use. Avoid hype, emojis, markdown headers, or invented certifications.',
      input: `Product name: ${params.name}\nCategory: ${params.category}\nSeller details: ${params.details}`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const text = interaction.output_text?.trim();
    if (!text) {
      throw new AiServiceError('AI returned an empty description. Please try again.', 502);
    }
    return text;
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    throw mapGeminiError(err);
  }
}

export async function suggestCategory(params: {
  name: string;
  description: string;
  categories: string[];
}): Promise<{ category: string; confidenceReason: string }> {
  const ai = getClient();
  if (!ai) {
    throw new AiServiceError(
      'Gemini AI is not configured on this server. Add GEMINI_API_KEY in environment secrets to enable AI category suggestions.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  try {
    const interaction = await ai.interactions.create({
      model: env.aiModel,
      system_instruction:
        'Choose the single best marketplace category strictly from the provided list for the described product. Return JSON matching the requested schema.',
      input: `Available categories:\n${params.categories.map((c) => `- ${c}`).join('\n')}\n\nProduct name: ${params.name}\nDescription: ${params.description}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            category: { type: 'string', description: 'Exact matching category name from the provided list.' },
            confidenceReason: { type: 'string', description: 'One short plain-English reason for this choice.' },
          },
          required: ['category', 'confidenceReason'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new AiServiceError('AI returned an empty category suggestion.', 502);
    }
    const parsed = JSON.parse(raw) as { category?: string; confidenceReason?: string };
    const matched =
      params.categories.find(
        (c) => c.toLowerCase() === String(parsed.category || '').toLowerCase()
      ) || params.categories[params.categories.length - 1];
    return {
      category: matched,
      confidenceReason: parsed.confidenceReason || 'Matched based on product name and description.',
    };
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    throw mapGeminiError(err);
  }
}

export async function rankRecommendationsWithGemini(params: {
  userSummary: string;
  candidates: Array<{ _id: string; name: string; categoryName: string; price: number; salesCount: number }>;
}): Promise<{ orderedIds: string[]; reason: string }> {
  const ai = getClient();
  if (!ai) {
    throw new AiServiceError(
      'Gemini AI is not configured.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  try {
    const interaction = await ai.interactions.create({
      model: env.aiModel,
      system_instruction:
        'Rank up to 6 product IDs that best match the shopper preferences. Use ONLY IDs from the provided candidates list.',
      input: `Shopper context: ${params.userSummary}\n\nCandidate products:\n${params.candidates
        .map(
          (c) =>
            `id=${c._id} | name=${c.name} | category=${c.categoryName} | price=${c.price} | popularity=${c.salesCount}`
        )
        .join('\n')}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            orderedIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Up to 6 candidate product IDs ranked best first.',
            },
            reason: {
              type: 'string',
              description: 'One concise sentence describing why these items were chosen.',
            },
          },
          required: ['orderedIds', 'reason'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const raw = interaction.output_text?.trim();
    if (!raw) throw new AiServiceError('Empty AI recommendation response.', 502);
    const parsed = JSON.parse(raw) as { orderedIds?: string[]; reason?: string };
    const validIds = new Set(params.candidates.map((c) => c._id));
    const orderedIds = (parsed.orderedIds || []).filter((id) => validIds.has(id)).slice(0, 6);
    if (orderedIds.length === 0) throw new AiServiceError('No valid IDs returned by AI.', 502);
    return {
      orderedIds,
      reason: parsed.reason || 'Curated for your local browsing activity.',
    };
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    throw mapGeminiError(err);
  }
}
