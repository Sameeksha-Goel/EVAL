import "dotenv/config"
import { S3Client, PutBucketCorsCommand } from "@aws-sdk/client-s3"

const client = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT!,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
  },
})

const command = new PutBucketCorsCommand({
  Bucket: process.env.S3_BUCKET_NAME!,
  CORSConfiguration: {
    CORSRules: [
      {
        AllowedHeaders: ["*"],
        AllowedMethods: ["GET", "PUT", "POST", "DELETE"],
        AllowedOrigins: ["http://localhost:3000", "https://*"],
        ExposeHeaders: ["ETag"],
        MaxAgeSeconds: 3000,
      },
    ],
  },
})

client
  .send(command)
  .then(() => console.log("CORS set successfully on bucket:", process.env.S3_BUCKET_NAME))
  .catch((err) => {
    console.error("Failed to set CORS:", err.message)
    process.exit(1)
  })
