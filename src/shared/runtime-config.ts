import { z } from 'zod';

export const runtimeConfigSchema = z
  .object({
    mode: z.union([z.literal('study'), z.literal('meeting')]),
  })
  .strict();

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;
