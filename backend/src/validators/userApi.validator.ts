import { z } from "zod";

/** Treat a blank form field as left out. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

export const createUserApiSchema = z
  .object({
    name: optionalText(80),
    url: optionalText(2000),
    header: z
      .object({
        name: z.string().trim().regex(/^[\w-]{1,100}$/, "Enter a valid header name, such as Authorization"),
        value: z.string().trim().regex(/^[\x20-\x7e]{1,4000}$/, "Enter the key without line breaks"),
      })
      .optional(),
    checks: z
      .array(
        z.object({
          method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
          path: z
            .string()
            .trim()
            .max(2000)
            .default("")
            .refine((path) => !/^[a-z][a-z\d+.-]*:\/\//i.test(path), "Enter only the part after the API address"),
          expectStatus: z.number().int().min(100).max(599).optional(),
          body: optionalText(20_000),
        }),
      )
      .max(20)
      .default([]),
    postman: z.unknown(),
  })
  .refine((data) => data.url || data.postman, {
    path: ["url"],
    message: "Enter the API address or choose a Postman file",
  });

export type CreateUserApiInput = z.infer<typeof createUserApiSchema>;
