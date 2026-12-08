import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const PLACEHOLDER_KEY = 'your_gemini_api_key_here';
const MAX_MESSAGE_LENGTH = 8000;
const MAX_HISTORY_TURNS = 20;

const SYSTEM_INSTRUCTION = [
  'You are My AI Chatbot, a warm, intelligent, and helpful AI assistant.',
  'Give clear, accurate, well-structured answers.',
  'Use concise markdown (bullet points, bold key terms, and code blocks when helpful).'
].join(' ');

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/**
 * Returns the configured Gemini API key, or null when missing/placeholder.
 */
function getConfiguredApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === PLACEHOLDER_KEY) {
    return null;
  }
  return key;
}

/**
 * Sanitizes client chat history into strict alternating user/model Content turns
 * ending on a model turn so the next user message remains valid.
 */
function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) {
    return [];
  }

  const cleaned = [];
  for (const item of rawHistory) {
    if (!item || (item.role !== 'user' && item.role !== 'model')) {
      continue;
    }

    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) {
      continue;
    }

    // Enforce strict role alternation starting with 'user'
    const expectedRole = cleaned.length % 2 === 0 ? 'user' : 'model';
    if (item.role !== expectedRole) {
      continue;
    }

    cleaned.push({
      role: item.role,
      parts: [{ text: text.slice(0, MAX_MESSAGE_LENGTH) }]
    });
  }

  // History passed to chats.create must end with a model turn before sendMessage()
  if (cleaned.length % 2 !== 0) {
    cleaned.pop();
  }

  // Keep only the most recent exchanges while preserving even user/model pairs
  if (cleaned.length > MAX_HISTORY_TURNS) {
    return cleaned.slice(cleaned.length - MAX_HISTORY_TURNS);
  }

  return cleaned;
}

/**
 * Maps Gemini API and network errors into friendly, safe user-facing messages.
 */
function formatFriendlyError(error) {
  const status = error?.status ?? error?.statusCode;
  const rawMessage = String(error?.message || '').toLowerCase();

  if (status === 401 || status === 403 || rawMessage.includes('api key')) {
    return {
      status: 401,
      message: 'Your Gemini API key looks invalid or unauthorized. Please check GEMINI_API_KEY in your .env file.'
    };
  }

  if (status === 429 || rawMessage.includes('quota') || rawMessage.includes('rate limit')) {
    return {
      status: 429,
      message: 'Too many requests right now. Please wait a moment and try sending your message again.'
    };
  }

  if (status === 404 || rawMessage.includes('model')) {
    return {
      status: 502,
      message: `The configured Gemini model (${GEMINI_MODEL}) could not be reached. Check GEMINI_MODEL in .env.`
    };
  }

  if (rawMessage.includes('fetch') || rawMessage.includes('network') || rawMessage.includes('enotfound')) {
    return {
      status: 503,
      message: 'Could not reach the Gemini service. Please check your internet connection and try again.'
    };
  }

  return {
    status: 500,
    message: 'Oops! Something went wrong while generating a response. Please try again.'
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    configured: Boolean(getConfiguredApiKey()),
    model: GEMINI_MODEL
  });
});

app.post('/api/chat', async (req, res) => {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return res.status(503).json({
      error: 'Gemini API key is not configured yet. Add your GEMINI_API_KEY to the .env file and restart the server.'
    });
  }

  const rawMessage = req.body?.message;
  if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
    return res.status(400).json({
      error: 'Please enter a message before sending.'
    });
  }

  const message = rawMessage.trim();
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Your message is a bit too long. Please keep it under ${MAX_MESSAGE_LENGTH} characters.`
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const history = sanitizeHistory(req.body?.history);

    const chat = ai.chats.create({
      model: GEMINI_MODEL,
      history,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7
      }
    });

    const response = await chat.sendMessage({ message });
    const reply = response?.text?.trim();

    if (!reply) {
      return res.status(502).json({
        error: 'I received an empty response from Gemini. Please try rephrasing your question.'
      });
    }

    return res.json({ reply });
  } catch (error) {
    console.error('Gemini API error:', error?.message || error);
    const friendly = formatFriendlyError(error);
    return res.status(friendly.status).json({ error: friendly.message });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err, _req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Invalid request format.' });
  }
  return next(err);
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`My AI Chatbot server is running at http://localhost:${PORT}`);
});
