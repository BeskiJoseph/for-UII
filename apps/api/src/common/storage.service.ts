import { BadRequestException, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "../config.js";

/** S3-compatible private storage (MinIO locally, S3 or R2 in production). Files are never public. */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3 = new S3Client({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    forcePathStyle: true,
  });

  async onModuleInit() {
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: config.S3_BUCKET }));
    } catch {
      await this.s3.send(new CreateBucketCommand({ Bucket: config.S3_BUCKET })).catch(() => undefined);
    }
  }

  private validateKey(key: string): void {
    if (
      !key ||
      typeof key !== "string" ||
      key.length > 255 ||
      key.startsWith("/") ||
      key.includes("..") ||
      key.includes("\\") ||
      key.includes("//") ||
      key.includes("\0") ||
      !/^[\w\-./]+$/.test(key)
    ) {
      throw new BadRequestException("Invalid storage key format.");
    }
  }

  async put(key: string, body: Buffer, contentType: string) {
    this.validateKey(key);
    await this.s3.send(
      new PutObjectCommand({ Bucket: config.S3_BUCKET, Key: key, Body: body, ContentType: contentType }),
    );
  }

  async get(key: string): Promise<Buffer> {
    this.validateKey(key);
    const r = await this.s3.send(new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }

  async delete(key: string): Promise<void> {
    this.validateKey(key);
    try {
      await this.s3.send(new DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
    } catch (err) {
      this.logger.error(
        `Failed to delete S3 object "${key}" from bucket "${config.S3_BUCKET}": ${err instanceof Error ? err.message : err}`,
        err instanceof Error ? err.stack : undefined,
      );
      throw err;
    }
  }
}
