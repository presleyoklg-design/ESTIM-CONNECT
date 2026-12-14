CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'system',
    "layout" TEXT NOT NULL DEFAULT 'comfortable',
    "notificationCategories" TEXT NOT NULL DEFAULT '{"academic":true,"administrative":true,"personal":true,"urgent":true}',
    "shortcuts" TEXT NOT NULL DEFAULT '["emploi","annonces","documents","cours"]',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserPreference_userId_key" ON "UserPreference"("userId");
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
