var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var StorageService_1;
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client, } from "@aws-sdk/client-s3";
import { config } from "../config.js";
/** S3-compatible private storage (MinIO locally, S3 or R2 in production). Files are never public. */
let StorageService = StorageService_1 = class StorageService {
    logger = new Logger(StorageService_1.name);
    s3 = new S3Client({
        endpoint: config.S3_ENDPOINT,
        region: config.S3_REGION,
        forcePathStyle: true,
    });
    async onModuleInit() {
        try {
            await this.s3.send(new HeadBucketCommand({ Bucket: config.S3_BUCKET }));
        }
        catch {
            await this.s3.send(new CreateBucketCommand({ Bucket: config.S3_BUCKET })).catch(() => undefined);
        }
    }
    validateKey(key) {
        if (!key ||
            typeof key !== "string" ||
            key.length > 255 ||
            key.startsWith("/") ||
            key.includes("..") ||
            key.includes("\\") ||
            key.includes("//") ||
            key.includes("\0") ||
            !/^[\w\-./]+$/.test(key)) {
            throw new BadRequestException("Invalid storage key format.");
        }
    }
    async put(key, body, contentType) {
        this.validateKey(key);
        await this.s3.send(new PutObjectCommand({ Bucket: config.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
    }
    async get(key) {
        this.validateKey(key);
        const r = await this.s3.send(new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
        return Buffer.from(await r.Body.transformToByteArray());
    }
    async delete(key) {
        this.validateKey(key);
        try {
            await this.s3.send(new DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
        }
        catch (err) {
            this.logger.error(`Failed to delete S3 object "${key}" from bucket "${config.S3_BUCKET}": ${err instanceof Error ? err.message : err}`, err instanceof Error ? err.stack : undefined);
            throw err;
        }
    }
};
StorageService = StorageService_1 = __decorate([
    Injectable()
], StorageService);
export { StorageService };
//# sourceMappingURL=storage.service.js.map