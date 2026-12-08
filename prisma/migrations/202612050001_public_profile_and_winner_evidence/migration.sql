ALTER TABLE "DrawResult"
ADD COLUMN "winnerPublicationUrl" VARCHAR(1000);

CREATE TABLE "SiteSettings" (
    "id" TEXT NOT NULL,
    "instagramUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);
