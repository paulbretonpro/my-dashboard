import { z } from 'zod'

/** Only allow http(s) links, so stored URLs can never become `javascript:` links in the UI. */
export const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(value => /^https?:\/\//i.test(value), { message: 'URL must use http or https' })
