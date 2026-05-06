import { z } from 'zod';

export const migrationBodySchema = z.object({
  cloudId: z.string().min(1).max(255),
  clientKey: z.string().min(1).max(255),
});

export type MigrationBody = z.infer<typeof migrationBodySchema>;
