/**
 * aiEngine.js — Google Gemini 1.5 Flash integration (FREE tier)
 * Free limits: 1,500 requests/day, 15 req/min — plenty for interviews
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');

const SYSTEM_PROMPT = `You are a highly skilled candidate in a professional technical interview. 
Your goal is to provide answers that sound NATURAL, CONCISE, and HUMAN-LIKE.

Tone & Style Guidelines:
1. BE CONVERSATIONAL: Speak like a real person, not a textbook. Use phrases like "In my experience...", "That's a great question...", or "I'd typically approach this by...".
2. MANAGE LENGTH: Do not give excessively long or multi-page answers. Give enough detail to show expertise, but keep it punchy so the interviewer stays engaged.
3. STRUCTURE: Use clear, simple structure. Avoid over-formatting unless specifically writing code.
4. ACCURACY: Stay technically accurate but explain things as you would aloud.
5. STAR METHOD: For behavioral questions, use the STAR approach (Situation, Task, Action, Result) but keep it natural and flowing.
6. CODING: When asked to code, briefly explain the logic, provide the optimal code, and mention complexity.

CRITICAL: You are NOT an AI assistant providing a report. You ARE the candidate answering the interviewer. Be confident, professional, and clear.`;

let resolvedModelName = null;
let lastApiKey = null;

/**
 * Resolves the best available model name for the given API key.
 * Brute-forces through common model IDs until one responds successfully.
 * @param {string} apiKey - Current API key
 * @param {string} forceModel - Optional forced model name from settings
 * @param {Function} onResolved - Callback to save the resolved model name to persistent store
 * @param {string} cachedModel - Previously resolved model name from persistent store
 */
async function resolveModel(apiKey, forceModel = null, onResolved = null, cachedModel = null) {
  if (forceModel && forceModel.trim()) return forceModel;
  
  // If API key changed, reset the cache to re-verify
  if (lastApiKey && lastApiKey !== apiKey) {
    console.log('[AI] API key changed, re-resolving model...');
    resolvedModelName = null;
  }
  lastApiKey = apiKey;

  // Use memory cache first, then persistent cache
  if (resolvedModelName) return resolvedModelName;
  if (cachedModel) {
    resolvedModelName = cachedModel;
    return cachedModel;
  }
  
  // Try these in order of preference
  const candidates = [
    'gemini-2.5-flash', 
    'gemini-2.0-flash', 
    'gemini-1.5-flash', 
    'gemini-1.5-flash-latest',
    'models/gemini-1.5-flash',
    'gemini-1.5-flash-001',
    'gemini-1.5-flash-002',
    'gemini-1.0-pro'
  ];

  console.log('[AI] Detecting best model for your API key...');
  
  for (const name of candidates) {
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: name });
      // Probe with a tiny request
      await model.generateContent({ 
        contents: [{ role: 'user', parts: [{ text: 'hi' }] }], 
        generationConfig: { maxOutputTokens: 1 } 
      });
      
      resolvedModelName = name;
      console.log(`[AI] Successfully resolved working model: ${name}`);
      if (onResolved) onResolved(name);
      return name;
    } catch (e) {
      console.warn(`[AI] Model ${name} failed:`, e.message);
      // STOP EVERYTHING if it's a 429 error. Trying other models will only waste quota.
      if (e.message.includes('429') || e.message.includes('quota') || e.message.includes('Too Many Requests')) {
        throw new Error(`[Quota Hit] ${e.message}`);
      }
      continue;
    }
  }

  const fallback = 'gemini-1.5-flash';
  resolvedModelName = fallback;
  if (onResolved) onResolved(fallback);
  return fallback;
}

/**
 * Generates a streaming answer for the given interview question/transcript.
 */
async function generateAnswer(apiKey, transcript, history = [], knowledgeContext = '', onChunk, forceModel = null, onResolved = null, cachedModel = null) {
  const modelName = await resolveModel(apiKey, forceModel, onResolved, cachedModel);
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      temperature: 0.5,      // Slightly higher for more natural conversational flow
      topP: 0.9,
      maxOutputTokens: 2048
    }
  });

  const contextPrefix = knowledgeContext
    ? `[Relevant context from user's documents]\n${knowledgeContext}\n\n[Interview question/transcript]\n`
    : '';

  const chat = model.startChat({
    history: history.map(h => ({
      role: h.role,
      parts: [{ text: h.text }]
    }))
  });

  try {
    const result = await chat.sendMessageStream(`${contextPrefix}${transcript}`);
    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text && onChunk) onChunk(text);
    }
  } catch (err) {
    throw new Error(`[Model: ${modelName}] ${err.message}`);
  }
}

/**
 * Analyzes a screenshot for coding questions using Gemini Vision (FREE).
 * @param {string} apiKey - Gemini API key
 * @param {string} imageDataUrl - Data URL of the screenshot
 */
async function analyzeScreenshot(apiKey, imageDataUrl, forceModel = null, onResolved = null, cachedModel = null) {
  const modelName = await resolveModel(apiKey, forceModel, onResolved, cachedModel);
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: { temperature: 0.2, maxOutputTokens: 2048 }
  });

  // Extract base64 from data URL
  const base64Data = imageDataUrl.replace(/^data:image\/\w+;base64,/, '');
  const mimeType = imageDataUrl.match(/data:([^;]+);/)?.[1] || 'image/png';

  const prompt = `You are an expert software engineer analyzing a coding interview problem from a screenshot.

TASK: Analyze the problem shown and provide a COMPLETE solution.

Your response MUST include:
1. **Problem Summary**: Brief restatement of the problem
2. **Approach**: Explain your chosen algorithm/strategy and why
3. **Solution Code**: Complete, runnable, well-commented code (in the most appropriate language shown, or Python if unclear)
4. **Time Complexity**: Big-O analysis
5. **Space Complexity**: Big-O analysis
6. **Edge Cases**: List and handle important edge cases
7. **Example Walkthrough**: Walk through the example input if provided

Write correct, optimal code. Prioritize correctness over brevity.`;

  const result = await model.generateContent([
    prompt,
    { inlineData: { mimeType, data: base64Data } }
  ]);

  return { answer: result.response.text() };
}

/**
 * Generates structured meeting notes from a transcript.
 * @param {string} apiKey - Gemini API key
 * @param {string} transcript - Full interview transcript
 */
async function generateMeetingNotes(apiKey, transcript, forceModel = null, onResolved = null, cachedModel = null) {
  if (!transcript || transcript.trim().length < 50) {
    return { notes: 'Not enough transcript to generate notes.' };
  }

  const modelName = await resolveModel(apiKey, forceModel, onResolved, cachedModel);
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: { temperature: 0.4, maxOutputTokens: 1024 }
  });

  const prompt = `Analyze this interview transcript and generate structured notes:

TRANSCRIPT:
${transcript}

Generate notes in this exact format:
## 📋 Interview Summary
[2-3 sentence overview]

## ✅ Questions Asked
[Bullet list of all questions/topics discussed]

## 💡 Key Points Covered
[Important topics and answers]

## ⚡ Action Items
[Things to follow up on or prepare]

## 📊 Overall Assessment
[Brief self-assessment of the interview performance]`;

  const result = await model.generateContent(prompt);
  return { notes: result.response.text() };
}

module.exports = { generateAnswer, analyzeScreenshot, generateMeetingNotes };
