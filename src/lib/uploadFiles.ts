import type { Attachment } from "@/lib/types";

/** The server takes at most this many files in one request. */
export const FILES_PER_REQUEST = 10;

/**
 * Uploads papers to a vakil, ten at a time (the most the server takes in one request), so a whole case folder can be chosen at once.
 * The result lines up with the files given: a file that could not be saved is undefined, and `error` says why (the first reason).
 */
export async function uploadFilesInBatches(vakilId: string, list: File[]): Promise<{ files: Array<Attachment | undefined>; error?: string }> {
  const files: Array<Attachment | undefined> = new Array(list.length).fill(undefined);
  let error: string | undefined;
  for (let start = 0; start < list.length; start += FILES_PER_REQUEST) {
    const part = list.slice(start, start + FILES_PER_REQUEST);
    const form = new FormData();
    for (const f of part) form.append("file", f);
    try {
      const response = await fetch(`/api/vakils/${vakilId}/files`, { method: "POST", body: form });
      const data = (await response.json().catch(() => ({}))) as { files?: Attachment[]; error?: string };
      if (response.ok && data.files) data.files.forEach((file, i) => (files[start + i] = file));
      else error ??= data.error ?? "Upload failed";
    } catch {
      error ??= "Upload failed. Check your connection and try again.";
    }
  }
  return { files, error };
}
