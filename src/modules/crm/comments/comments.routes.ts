import { Router } from 'express';
import { createCommentsController } from './comments.controller';
import type { CommentsService } from './comments.service';

export function createCommentsRouter(service: CommentsService): Router {
  const router = Router();
  const ctrl = createCommentsController(service);

  router.get('/:directory/:recordId/comments', ctrl.listComments);
  router.post('/:directory/:recordId/comments', ctrl.addComment);
  router.put('/:directory/:recordId/comments/:commentId', ctrl.updateComment);
  router.delete('/:directory/:recordId/comments/:commentId', ctrl.deleteComment);

  return router;
}
