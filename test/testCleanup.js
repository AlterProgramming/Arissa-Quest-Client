import { rm } from 'node:fs/promises';

export async function removeTreeWithRetry(targetPath, attempts = 6) {
  let lastError = null;

  for (let index = 0; index < attempts; index += 1) {
    try {
      await rm(targetPath, { recursive: true, force: true });
      return;
    } catch (error) {
      if (!isRetryableError(error) || index === attempts - 1) {
        throw error;
      }

      lastError = error;
      await delay(40 * (index + 1));
    }
  }

  if (lastError) {
    throw lastError;
  }
}

function isRetryableError(error) {
  return error?.code === 'EBUSY' || error?.code === 'ENOTEMPTY' || error?.code === 'EPERM';
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
