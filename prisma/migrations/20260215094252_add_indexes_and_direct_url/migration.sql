-- CreateIndex
CREATE INDEX "ComparisonSession_userId_idx" ON "ComparisonSession"("userId");

-- CreateIndex
CREATE INDEX "ComparisonSession_userId_status_idx" ON "ComparisonSession"("userId", "status");

-- CreateIndex
CREATE INDEX "ComparisonSession_createdAt_idx" ON "ComparisonSession"("createdAt");

-- CreateIndex
CREATE INDEX "Document_sessionId_idx" ON "Document"("sessionId");

-- CreateIndex
CREATE INDEX "Document_userId_idx" ON "Document"("userId");

-- CreateIndex
CREATE INDEX "ExtractedField_documentId_idx" ON "ExtractedField"("documentId");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");
