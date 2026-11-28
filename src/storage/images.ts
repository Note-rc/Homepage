/**
 * 设备本地的二进制 / 句柄数据，存放在 IndexedDB，不参与同步与导出：
 *  - images：背景图片
 *  - handles：本地文件同步用的 FileSystemFileHandle
 */

const DB_NAME = 'homepage-local'
const IMAGES = 'images'
const HANDLES = 'handles'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(IMAGES)
      request.result.createObjectStore(HANDLES)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const request = fn(tx.objectStore(store))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
        tx.oncomplete = () => db.close()
      }),
  )
}

export function saveImage(id: string, blob: Blob): Promise<IDBValidKey> {
  return run(IMAGES, 'readwrite', (s) => s.put(blob, id))
}

export function getImage(id: string): Promise<Blob | undefined> {
  return run(IMAGES, 'readonly', (s) => s.get(id) as IDBRequest<Blob | undefined>)
}

export function deleteImage(id: string): Promise<undefined> {
  return run(IMAGES, 'readwrite', (s) => s.delete(id) as IDBRequest<undefined>)
}

export function saveHandle(key: string, handle: FileSystemFileHandle): Promise<IDBValidKey> {
  return run(HANDLES, 'readwrite', (s) => s.put(handle, key))
}

export function getHandle(key: string): Promise<FileSystemFileHandle | undefined> {
  return run(HANDLES, 'readonly', (s) => s.get(key) as IDBRequest<FileSystemFileHandle | undefined>)
}

export function deleteHandle(key: string): Promise<undefined> {
  return run(HANDLES, 'readwrite', (s) => s.delete(key) as IDBRequest<undefined>)
}
