import z from "zod";

export const separatedSetOf = <T extends z.ZodType<unknown, string>>(
  separator: string,
  itemSchema: T,
  isNonEmpty: boolean = true,
) =>
  z
    .string()
    .transform(
      (val) =>
        new Set(
          val.trim() === ""
            ? []
            : val
                .split(separator)
                .map((s) => s.trim())
                .filter((s) => s.length > 0),
        ),
    )
    .pipe(isNonEmpty ? z.set(itemSchema).nonempty() : z.set(itemSchema));

export const commaSeparatedSetOf = <T extends z.ZodType<unknown, string>>(
  itemSchema: T,
  isNonEmpty: boolean = true,
) => separatedSetOf(",", itemSchema, isNonEmpty);
