import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { generateAIResponse } from '../services/aiService';
import { answer } from '../services/chatService';
import type { ChatTurn } from '../config/ai';
import { saveHistory, getHistoryByUser, deleteHistory, deleteConversation, clearHistory } from '../services/historyService';

export const evaluateExam = async (req: Request, res: Response) => {
  try {
    const { questions, answers, command } = req.body;

    if (!questions || !answers) {
      return res.status(400).json({ error: 'Questões e respostas são obrigatórias.' });
    }

    const normalizeAnswer = (ans: any) => {
      if (ans === true || ans === 'V' || (typeof ans === 'string' && ans.toLowerCase() === 'verdadeiro')) return true;
      if (ans === false || ans === 'F' || (typeof ans === 'string' && ans.toLowerCase() === 'falso')) return false;
      return ans;
    };

    let correctCount = 0;
    const totalQuestions = questions.length;
    const details: any[] = [];

    questions.forEach((q: any, index: number) => {
      const studentAnsIndex = answers[index];

  const isAnswered = studentAnsIndex !== undefined && studentAnsIndex !== '' &&
    (typeof studentAnsIndex !== 'string' || studentAnsIndex.trim() !== '');

  let isCorrect = false;

  if (isAnswered) {
    if (q.type === 'short_answer') {
      const studentClean = String(studentAnsIndex).trim().toLowerCase();
      const expectedClean = String(q.expectedAnswer || '').trim().toLowerCase();
      isCorrect = expectedClean !== '' && studentClean === expectedClean;
    } else {
      isCorrect = normalizeAnswer(studentAnsIndex) === normalizeAnswer(q.correctAnswer);
    }
  }

  if (isCorrect) {
    correctCount++;
  }

      let studentAnswerText = '(sem resposta)';

      if (isAnswered) {
    if (q.type === 'multiple_choice' && q.options) {
      studentAnswerText = q.options[studentAnsIndex] !== undefined ? q.options[studentAnsIndex] : String(studentAnsIndex);
    } else if (q.type === 'true_false') {
      studentAnswerText = studentAnsIndex === true ? 'Verdadeiro' : 'Falso';
    } else {
      studentAnswerText = String(studentAnsIndex);
    }
  }

      if (q.type === 'multiple_choice' && q.options && studentAnsIndex !== undefined) {
        studentAnswerText = q.options[studentAnsIndex] !== undefined ? q.options[studentAnsIndex] : String(studentAnsIndex);
      } else if (q.type === 'true_false' && studentAnsIndex !== undefined) {
        studentAnswerText = studentAnsIndex === true ? 'Verdadeiro' : 'Falso';
      } else if (studentAnsIndex !== undefined) {
        studentAnswerText = String(studentAnsIndex);
      }

      let correctAnswerText = '';
      if (q.type === 'multiple_choice' && q.options) {
        correctAnswerText = q.correctAnswer !== undefined && q.options[q.correctAnswer] ? q.options[q.correctAnswer] : 'N/A';
      } else if (q.type === 'true_false') {
        correctAnswerText = q.correctAnswer ? 'Verdadeiro' : 'Falso';
      } else {
        correctAnswerText = q.expectedAnswer || 'Ver contexto';
      }

      details.push({
        question: q.question,
        studentAnswer: studentAnswerText,
        correctAnswer: correctAnswerText,
        isCorrect: isCorrect,
        explanation: q.explanation || 'Sem explicação adicional.'
      });
    });

    const percentage = Math.round((correctCount / totalQuestions) * 100);
    const score = Number(((percentage * 20) / 100).toFixed(1));

    let evaluationPrompt = `És um professor a analisar o desempenho de um aluno num exame.\n\n`;
    evaluationPrompt += `Comando: ${command || 'Exame'}\n`;
    evaluationPrompt += `Estatísticas do Aluno:\n`;
    evaluationPrompt += `- Respostas Corretas: ${correctCount} de ${totalQuestions}\n`;
    evaluationPrompt += `- Percentagem: ${percentage}%\n`;
    evaluationPrompt += `- Nota (0 a 20): ${score}\n\n`;
    evaluationPrompt += `Com base nestes dados reais, escreve APENAS um parágrafo de feedback detalhado, construtivo e motivador sobre o desempenho geral do aluno, destacando pontos fortes e o que deve melhorar (em português de Moçambique).\n`;
    evaluationPrompt += `Devolve o resultado estritamente em formato JSON com a seguinte estrutura:\n`;
    evaluationPrompt += `{\n  "feedback": "O teu texto de feedback aqui..."\n}`;

    const responseText = await generateAIResponse(evaluationPrompt, '');

    let feedbackText = `Obtiveste ${correctCount} respostas corretas num total de ${totalQuestions} questões (${percentage}%). Continua a dedicar-te aos estudos para alcançares resultados ainda melhores.`;

    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      const jsonString = jsonMatch ? jsonMatch[0] : responseText;
      const parsedAi = JSON.parse(jsonString);
      if (parsedAi.feedback && typeof parsedAi.feedback === 'string') {
        feedbackText = parsedAi.feedback;
      }
    } catch (e) {
    }

    const evaluation = {
      score,
      percentage,
      correctCount,
      totalQuestions,
      feedback: feedbackText,
      details
    };

    res.json({ evaluation });
  } catch (error: any) {
    console.error('Erro no evaluateExam:', error.message);
    res.status(500).json({ error: error.message });
  }
};

export const listHistory = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;
    const limit = Math.min(parseInt(req.query.limit as string) || 300, 500);
    const history = await getHistoryByUser(userId, token, limit);
    res.json(history);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const removeHistory = async (req: Request, res: Response) => {
  try {
    await deleteHistory(req.params.id, req.userId, req.supabaseToken);
    res.json({ message: 'Entrada eliminada.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const removeConversation = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    await deleteConversation(id, req.userId, req.supabaseToken);
    res.json({ message: 'Conversa eliminada.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const clearUserHistory = async (req: Request, res: Response) => {
  try {
    await clearHistory(req.userId, req.supabaseToken);
    res.json({ message: 'Histórico limpo.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

const MAX_COMMAND = 4000;

const sanitizeHistory = (raw: unknown): ChatTurn[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is ChatTurn =>
        !!m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim() !== ''
    )
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_COMMAND) }));
};

export const handleCommand = async (req: Request, res: Response) => {
  try {
    const command = typeof req.body.command === 'string' ? req.body.command.trim() : '';

    if (!command) {
      return res.status(400).json({ error: 'Escreva uma mensagem.' });
    }
    if (command.length > MAX_COMMAND) {
      return res.status(400).json({ error: `A mensagem é demasiado longa (máximo ${MAX_COMMAND} caracteres).` });
    }

    const { response, documentsUsed } = await answer({
      userId: req.userId,
      token: req.supabaseToken,
      command,
      history: sanitizeHistory(req.body.history),
    });

    const conversationId =
      typeof req.body.conversationId === 'string' && UUID_RE.test(req.body.conversationId)
        ? req.body.conversationId
        : randomUUID();

    try {
      await saveHistory(req.userId, command, response, documentsUsed, req.supabaseToken, conversationId);
    } catch (historyError) {
      console.error('Erro ao guardar histórico:', (historyError as Error).message);
    }

    res.json({ response, conversationId });
  } catch (error) {
    const message = (error as Error).message;
    console.error('Erro no handleCommand:', error);
    if (message.includes('API key')) return res.status(500).json({ error: 'Chave da API inválida ou não configurada.' });
    if (message.includes('Timeout')) return res.status(504).json({ error: 'A resposta demorou demasiado. Tente novamente.' });
    if (/column .*does not exist|schema cache/i.test(message)) {
      return res.status(500).json({ error: 'Base de dados desatualizada. Execute migracao_materiais_e_disciplinas.sql no Supabase.' });
    }
    if (/model|404|not found/i.test(message)) {
      return res.status(500).json({ error: 'Modelo de IA inválido ou indisponível. Verifique AI_MODEL e AI_PROVIDER.' });
    }
    res.status(500).json({ error: 'Não foi possível gerar a resposta neste momento.' });
  }
};
