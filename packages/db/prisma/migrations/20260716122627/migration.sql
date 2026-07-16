-- CreateTable
CREATE TABLE "mcp_tool_event" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "techniqueSlug" TEXT,
    "success" BOOLEAN NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_tool_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mcp_tool_event_userId_idx" ON "mcp_tool_event"("userId");

-- CreateIndex
CREATE INDEX "mcp_tool_event_toolName_idx" ON "mcp_tool_event"("toolName");

-- AddForeignKey
ALTER TABLE "mcp_tool_event" ADD CONSTRAINT "mcp_tool_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
