import path from 'node:path';
import { promises as fs } from 'node:fs';

const STORE_VERSION = 1;

export function createSessionPersistence({ filePath = '', logger = console } = {}) {
  let writeChain = Promise.resolve();

  return {
    filePath,

    async load() {
      if (!filePath) {
        return [];
      }

      try {
        const raw = await fs.readFile(filePath, 'utf8');
        if (!raw.trim()) {
          return [];
        }

        const parsed = JSON.parse(raw);
        return Array.isArray(parsed?.sessions) ? parsed.sessions : [];
      } catch (error) {
        if (error?.code === 'ENOENT') {
          return [];
        }

        logPersistenceWarning(
          logger,
          `Failed to load persisted sessions from ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
        );
        return [];
      }
    },

    save(sessions) {
      if (!filePath) {
        return Promise.resolve();
      }

      const snapshot = {
        version: STORE_VERSION,
        persistedAt: new Date().toISOString(),
        sessions,
      };
      const payload = JSON.stringify(snapshot, null, 2);

      writeChain = writeChain
        .catch(() => {})
        .then(async () => {
          await fs.mkdir(path.dirname(filePath), { recursive: true });
          await fs.writeFile(filePath, payload, 'utf8');
        })
        .catch((error) => {
          logPersistenceWarning(
            logger,
            `Failed to persist sessions to ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
          );
        });

      return writeChain;
    },

    flush() {
      return writeChain.catch(() => {});
    },
  };
}

function logPersistenceWarning(logger, message) {
  if (typeof logger?.warn === 'function') {
    logger.warn(`[Arissa] ${message}`);
    return;
  }

  if (typeof logger?.error === 'function') {
    logger.error(`[Arissa] ${message}`);
  }
}
