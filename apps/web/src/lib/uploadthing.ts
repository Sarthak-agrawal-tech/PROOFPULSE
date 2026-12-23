import { generateReactHelpers } from "@uploadthing/react";

export const { useUploadThing } = generateReactHelpers<any>({
  url: `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/uploadthing`,
});
