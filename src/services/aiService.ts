import { complete } from '../config/ai';

export interface ExamQuestion {
  type: 'multiple_choice' | 'true_false' | 'short_answer';
  question: string;
  options?: string[];
  correctAnswer?: number | boolean;
  expectedAnswer?: string;
  explanation?: string;
}

export interface ExamData {
  title: string;
  instructions?: string;
  questions: ExamQuestion[];
}

export const generateAIResponse = (prompt: string, system = ''): Promise<string> =>
  complete({
    system: system || undefined,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.5,
    maxTokens: 2000,
  });

export const stripAnswers = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !/^\s*(\*\*)?\s*(resposta correta|resposta esperada|explica[cç][aã]o)\b/i.test(line))
    .join('\n');

export const convertExamToJSON = async (examText: string): Promise<ExamData | null> => {
  const prompt = `Converte o exame abaixo num objeto JSON válido.

TEXTO DO EXAME:
${examText}

REGRAS:
1. Devolve apenas o JSON, sem texto antes ou depois e sem markdown.
2. Cada questão tem "type": "multiple_choice", "true_false" ou "short_answer".
3. Perguntas abertas ("Explique...", "Descreva...") são "short_answer" com "expectedAnswer" resumido.
4. Escolha múltipla: "options" com os textos das opções (sem a letra) e "correctAnswer" com o índice (0 para A, 1 para B...), segundo a linha "Resposta correta" do texto.
5. Verdadeiro/falso: "correctAnswer" é true ou false, segundo a linha "Resposta correta".
6. Se existir uma linha "Explicação", copia-a para "explanation".

ESTRUTURA:
{"title":"...","instructions":"...","questions":[{"type":"short_answer","question":"...","expectedAnswer":"...","explanation":"..."}]}`;

  try {
    const raw = await complete({
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      maxTokens: 8000,
      json: true,
      timeoutMs: 60000,
    });

    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end === -1) return null;

    const parsed = JSON.parse(raw.slice(start, end + 1)) as ExamData;
    return Array.isArray(parsed.questions) && parsed.questions.length > 0 ? parsed : null;
  } catch (error) {
    console.error('Erro na conversão do exame:', (error as Error).message);
    return null;
  }
};
