import { Request, Response } from 'express';
import { createDocument, getDocumentsByUser, getDocumentById, deleteDocument } from '../services/documentService';

export const uploadDocument = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;
    const file = req.file;
    const { title } = req.body;
    const subject = typeof req.body.subject === 'string' ? req.body.subject.trim().slice(0, 120) : '';

    if (!file) return res.status(400).json({ error: 'Nenhum ficheiro enviado.' });
    if (!title) return res.status(400).json({ error: 'Título é obrigatório.' });

    const doc = await createDocument(userId, file, title, token, subject);
    res.status(201).json(doc);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro interno ao processar o documento.' });
  }
};

export const listDocuments = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;
    const docs = await getDocumentsByUser(userId, token);
    res.json(docs);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getDocument = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;
    const docId = req.params.id;
    const doc = await getDocumentById(docId, userId, token);
    res.json(doc);
  } catch (error: any) {
    res.status(404).json({ error: error.message });
  }
};

export const removeDocument = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;
    const docId = req.params.id;
    await deleteDocument(docId, userId, token);
    res.json({ message: 'Documento eliminado.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
