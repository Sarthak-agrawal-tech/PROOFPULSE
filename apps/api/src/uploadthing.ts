import { randomUUID } from "node:crypto";
import { getAuth } from "@clerk/express";
import { z } from "zod";
import { createUploadthing, type FileRouter } from "uploadthing/express";
import { UploadThingError } from "uploadthing/server";
import { addMediaAsset, investigations } from "./persistence.js";

const f = createUploadthing();
const clerkConfigured = Boolean(process.env.CLERK_SECRET_KEY && process.env.CLERK_PUBLISHABLE_KEY);
const documentTypes = [
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
] as const;

export const uploadRouter = {
  investigationMedia: f({
    image: { maxFileSize: "8MB", maxFileCount: 1 },
    video: { maxFileSize: "32MB", maxFileCount: 1 },
    pdf: { maxFileSize: "16MB", maxFileCount: 1 },
    ...Object.fromEntries(documentTypes.map((type) => [type, { maxFileSize: "16MB", maxFileCount: 1 }])),
  })
    .input(z.object({ investigationId: z.string().uuid() }))
    .middleware(({ req, input }) => {
      const userId = clerkConfigured ? getAuth(req).userId : "local-development";
      if (!userId) throw new UploadThingError("Sign in before uploading evidence.");
      const investigation = investigations.get(input.investigationId);
      if (!investigation || investigation.ownerUserId !== userId) {
        throw new UploadThingError("Only the investigation owner can upload evidence files.");
      }
      return { userId, investigationId: investigation.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const investigation = investigations.get(metadata.investigationId);
      if (!investigation || investigation.ownerUserId !== metadata.userId) {
        throw new UploadThingError("The investigation is no longer available to this user.");
      }
      const asset = {
        id: randomUUID(),
        publicId: file.key,
        secureUrl: file.ufsUrl,
        mimeType: file.type,
        sizeBytes: file.size,
        checksum: file.fileHash,
        relationType: "investigation",
        relationId: investigation.id,
        createdAt: new Date().toISOString(),
        ownerUserId: metadata.userId,
      };
      const added = await addMediaAsset(asset);
      if (!added) throw new UploadThingError("This uploaded file is already attached to the investigation.");
      return { asset: { id: asset.id, publicId: asset.publicId, secureUrl: asset.secureUrl, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes, createdAt: asset.createdAt } };
    }),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;
