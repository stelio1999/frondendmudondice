import { Router } from 'express';
import { uploadDocument, listDocuments, getDocument, removeDocument } from '../controllers/documentController';
import { authenticate } from '../middleware/auth';
import { requireTeacher } from '../middleware/requireTeacher';
import multer from 'multer';

const upload = multer({ storage: multer.memoryStorage() });
const router = Router();

router.use(authenticate);

router.post('/upload', requireTeacher, upload.single('file'), uploadDocument);

router.get('/', listDocuments);
router.get('/:id', getDocument);

router.delete('/:id', requireTeacher, removeDocument);

export default router;
