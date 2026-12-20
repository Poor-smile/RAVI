import { readFile } from "node:fs/promises";
import { atomicWriteFile } from "./atomic-file.mjs";

export function createFirstRunStore(filePath) {
  let pending = Promise.resolve();
  const save = (completed) => {
    pending = pending.catch(() => {}).then(async () => {
      const state = { completed, version: 1 };
      await atomicWriteFile(filePath, JSON.stringify(state));
      return state;
    });
    return pending;
  };
  return {
    async get() {
      await pending;
      try {
        const state = JSON.parse(await readFile(filePath, "utf8"));
        return { completed: state?.completed === true, version: 1 };
      } catch (error) {
        if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
        return { completed: false, version: 1 };
      }
    },
    complete: () => save(true),
    reset: () => save(false),
  };
}
