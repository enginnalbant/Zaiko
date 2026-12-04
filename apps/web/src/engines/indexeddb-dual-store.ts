import { ClientPersistencePort, QueuedClientCommand } from '@zaiko/ui-workspace';

function openIdb(dbName: string, storeName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(dbName: string, storeName: string, key: string, value: any): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openIdb(dbName, storeName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function idbGet<T>(dbName: string, storeName: string, key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openIdb(dbName, storeName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as T) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

/**
 * Physically Separated Dual-IndexedDB Engine for Zaiko Web PWA:
 * - `zaiko_web_app_v2`: Operational cache & durable client outbox queue
 * - `zaiko_web_ai_v2`: Isolated AI conversation & derived context cache
 */
export class WebIndexedDbDualStore implements ClientPersistencePort {
  readonly storageEngineName = 'IndexedDB Dual-Store + PWA ServiceWorker';
  readonly appStoreName = 'zaiko_web_app_v2';
  readonly aiStoreName = 'zaiko_web_ai_v2';

  async saveSnapshot(snapshot: any): Promise<void> {
    await idbPut(this.appStoreName, 'operational', 'snapshot', snapshot);
  }

  async loadSnapshot(): Promise<any | null> {
    return idbGet(this.appStoreName, 'operational', 'snapshot');
  }

  async saveOutbox(queue: QueuedClientCommand[]): Promise<void> {
    await idbPut(this.appStoreName, 'operational', 'outbox', queue);
  }

  async loadOutbox(): Promise<QueuedClientCommand[]> {
    return (await idbGet<QueuedClientCommand[]>(this.appStoreName, 'operational', 'outbox')) || [];
  }

  async saveAiHistory(messages: any[]): Promise<void> {
    await idbPut(this.aiStoreName, 'intelligence', 'chat_history', messages);
  }

  async loadAiHistory(): Promise<any[]> {
    return (await idbGet<any[]>(this.aiStoreName, 'intelligence', 'chat_history')) || [];
  }
}
