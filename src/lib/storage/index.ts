import "server-only";

import { mkdir, readFile, writeFile, unlink } from "fs/promises";
import { existsSync } from "fs";
import { join } from "path";

import { storageEnv } from "@/lib/env";

// ── Storage interface ─────────────────────────────────────────

export interface StorageProvider {
  upload(key: string, data: Buffer): Promise<void>;
  download(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  getSignedUrl(key: string, expiresIn?: number): Promise<string>;
}

// ── Local filesystem storage ──────────────────────────────────

const LOCAL_BASE = join(process.cwd(), ".storage");

class LocalStorage implements StorageProvider {
  private async ensureDir(filePath: string) {
    const dir = join(LOCAL_BASE, filePath.split("/").slice(0, -1).join("/"));
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
    }
  }

  async upload(key: string, data: Buffer): Promise<void> {
    const filePath = join(LOCAL_BASE, key);
    await this.ensureDir(key);
    await writeFile(filePath, data);
  }

  async download(key: string): Promise<Buffer> {
    const filePath = join(LOCAL_BASE, key);
    return readFile(filePath);
  }

  async delete(key: string): Promise<void> {
    const filePath = join(LOCAL_BASE, key);
    await unlink(filePath);
  }

  async getSignedUrl(key: string): Promise<string> {
    // Local storage doesn't support signed URLs; return a relative path
    return `/api/storage/${key}`;
  }
}

// ── S3 / R2 storage ──────────────────────────────────────────

class S3Storage implements StorageProvider {
  private bucket: string;
  private region: string;
  private endpoint: string;

  constructor() {
    const cfg = storageEnv();
    if (!cfg.S3_BUCKET) throw new Error("S3_BUCKET is required");
    this.bucket = cfg.S3_BUCKET;
    this.region = cfg.S3_REGION;
    this.endpoint = cfg.S3_ENDPOINT ?? "";
  }

  private async getClient() {
    const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");

    const client = new S3Client({
      region: this.region,
      endpoint: this.endpoint || undefined,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });

    return { client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, getSignedUrl };
  }

  async upload(key: string, data: Buffer): Promise<void> {
    const { client, PutObjectCommand } = await this.getClient();
    await client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
      }),
    );
  }

  async download(key: string): Promise<Buffer> {
    const { client, GetObjectCommand } = await this.getClient();
    const response = await client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );

    const stream = response.Body;
    if (!stream) throw new Error("Empty response from S3");

    // Convert readable stream to Buffer
    const chunks: Uint8Array[] = [];
    const reader = stream.transformToWebStream().getReader();
    let done = false;
    while (!done) {
      const result = await reader.read();
      done = result.done;
      if (result.value) chunks.push(result.value);
    }
    return Buffer.concat(chunks);
  }

  async delete(key: string): Promise<void> {
    const { client, DeleteObjectCommand } = await this.getClient();
    await client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async getSignedUrl(key: string, expiresIn = 3600): Promise<string> {
    const { client, GetObjectCommand, getSignedUrl } = await this.getClient();
    return getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
      { expiresIn },
    );
  }
}

// ── Factory ───────────────────────────────────────────────────

let cached: StorageProvider | undefined;

export function getStorage(): StorageProvider {
  if (cached) return cached;

  const cfg = storageEnv();
  cached = cfg.STORAGE_PROVIDER === "s3" ? new S3Storage() : new LocalStorage();
  return cached;
}
