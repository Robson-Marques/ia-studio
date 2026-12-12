// shadcn helper padrão: combina clsx + tailwind-merge.
// Toda primitive shadcn consome este `cn`.
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
