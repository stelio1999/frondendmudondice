import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

export const provider = process.env.AI_PROVIDER || 'openai';
const apiKey = process.env.AI_API_KEY;

export const model = provider === 'gemini' ? 'gemini-3.1-flash-lite' : 'gpt-3.5-turbo';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompleteOptions {
  system?: string;
  messages: ChatTurn[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
}

const genAI = provider === 'gemini' ? new GoogleGenerativeAI(apiKey!) : null;
const openai = provider === 'gemini' ? null : new OpenAI({ apiKey });

export const normalizeTurns = (turns: ChatTurn[]): ChatTurn[] => {
  const merged: ChatTurn[] = [];
  for (const turn of turns) {
    if (!turn.content?.trim()) continue;
    const last = merged[merged.length - 1];
    if (last && last.role === turn.role) last.content += `\n\n${turn.content}`;
    else merged.push({ role: turn.role, content: turn.content });
  }
  while (merged.length && merged[0].role !== 'user') merged.shift();
  return merged;
};

export const complete = async (options: CompleteOptions): Promise<string> => {
  const { system, temperature = 0.6, maxTokens = 4000, json = false, timeoutMs = 60000 } = options;
  const messages = normalizeTurns(options.messages);
  if (messages.length === 0) throw new Error('Mensagem vazia.');

  const run = async (): Promise<string> => {
    if (genAI) {
      const gemini = genAI.getGenerativeModel({ model, ...(system ? { systemInstruction: system } : {}) });
      const result = await gemini.generateContent({
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      });
      return result.response.text();
    }

    const completion = await openai!.chat.completions.create({
      model,
      messages: [...(system ? [{ role: 'system' as const, content: system }] : []), ...messages],
      temperature,
      max_tokens: maxTokens,
      ...(json ? { response_format: { type: 'json_object' as const } } : {}),
    });
    return completion.choices[0].message.content || '';
  };

  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timeout na resposta da IA')), timeoutMs);
  });

  try {
    return await Promise.race([run(), timeout]);
  } finally {
    clearTimeout(timer);
  }
};
