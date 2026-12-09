/**
 * Interfaz preparada para incorporar cifrado local (p. ej. Web Crypto API AES-GCM)
 * sin reestructurar los repositorios ni la UI en una etapa futura.
 */
export interface StorageCodec<T = unknown> {
  encode(payload: T): Promise<T>;
  decode(stored: T): Promise<T>;
}

export class PassThroughCodec<T = unknown> implements StorageCodec<T> {
  async encode(payload: T): Promise<T> {
    return payload;
  }

  async decode(stored: T): Promise<T> {
    return stored;
  }
}
