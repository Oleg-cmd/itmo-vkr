import type { PoolClient } from 'pg';
import { getDirectory } from '@/platform/catalog/registry-manager';
import type { PlatformServices } from '@/platform/types';
import { ErrorCodes } from '@/utils/error-codes';
import { err, ok, type Result } from '@/utils/result';

export interface Comment {
  id: number;
  directory: string;
  record_id: number;
  author_id: string;
  content: string;
  created_at: Date;
  updated_at: Date;
}

async function fetchComment(client: PoolClient, id: number): Promise<Comment | null> {
  const res = await client.query<Comment>(
    `SELECT * FROM _comments WHERE id = $1 AND is_deleted = false`,
    [id],
  );
  return res.rows[0] ?? null;
}

interface PaginatedComments {
  comments: Comment[];
  total: number;
  page: number;
  limit: number;
}

async function listComments(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  page = 1,
  limit = 50,
): Promise<Result<PaginatedComments>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const offset = (page - 1) * limit;
    const res = await client.query<Comment & { _total_count: string }>(
      `SELECT *, COUNT(*) OVER() AS _total_count FROM _comments
       WHERE directory = $1 AND record_id = $2 AND is_deleted = false
       ORDER BY id LIMIT $3 OFFSET $4`,
      [directory, recordId, limit, offset],
    );

    const total = res.rows.length > 0 ? parseInt(res.rows[0]!._total_count, 10) : 0;
    const comments = res.rows.map(({ _total_count, ...row }) => row as Comment);
    return ok({ comments, total, page, limit });
  });
}

async function addComment(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  authorId: string,
  content: string,
): Promise<Result<Comment>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const res = await client.query<Comment>(
      `INSERT INTO _comments (directory, record_id, author_id, content)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [directory, recordId, authorId, content],
    );
    return ok(res.rows[0]!);
  });
}

async function updateComment(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  commentId: number,
  authorId: string,
  content: string,
): Promise<Result<Comment>> {
  return services.withTenantContext(cloudId, async (client) => {
    const comment = await fetchComment(client, commentId);
    if (!comment) return err(ErrorCodes.COMMENT_NOT_FOUND, `Comment ${commentId} not found`);
    if (comment.directory !== directory || comment.record_id !== recordId) {
      return err(ErrorCodes.COMMENT_NOT_FOUND, `Comment ${commentId} not found`);
    }
    if (comment.author_id !== authorId) {
      return err(ErrorCodes.COMMENT_FORBIDDEN, 'Only the author can edit this comment');
    }

    const res = await client.query<Comment>(
      `UPDATE _comments SET content = $1, updated_at = now()
       WHERE id = $2 RETURNING *`,
      [content, commentId],
    );
    return ok(res.rows[0]!);
  });
}

async function deleteComment(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  commentId: number,
  authorId: string,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const comment = await fetchComment(client, commentId);
    if (!comment) return err(ErrorCodes.COMMENT_NOT_FOUND, `Comment ${commentId} not found`);
    if (comment.directory !== directory || comment.record_id !== recordId) {
      return err(ErrorCodes.COMMENT_NOT_FOUND, `Comment ${commentId} not found`);
    }
    if (comment.author_id !== authorId) {
      return err(ErrorCodes.COMMENT_FORBIDDEN, 'Only the author can delete this comment');
    }

    await client.query(
      `UPDATE _comments SET is_deleted = true, deleted_at = now() WHERE id = $1`,
      [commentId],
    );
    return ok(undefined);
  });
}

export function createCommentsService(services: PlatformServices) {
  return {
    listComments: (cloudId: string, dir: string, recordId: number, page?: number, limit?: number) =>
      listComments(services, cloudId, dir, recordId, page, limit),
    addComment: (cloudId: string, dir: string, recordId: number, authorId: string, content: string) =>
      addComment(services, cloudId, dir, recordId, authorId, content),
    updateComment: (cloudId: string, dir: string, recordId: number, commentId: number, authorId: string, content: string) =>
      updateComment(services, cloudId, dir, recordId, commentId, authorId, content),
    deleteComment: (cloudId: string, dir: string, recordId: number, commentId: number, authorId: string) =>
      deleteComment(services, cloudId, dir, recordId, commentId, authorId),
  };
}

export type CommentsService = ReturnType<typeof createCommentsService>;
