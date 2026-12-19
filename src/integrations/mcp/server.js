require("dotenv").config({ quiet: true });
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { createSibmsMcpServer } = require("./mcp.server");

async function main() {
  const server = createSibmsMcpServer({
    allowWrites: process.env.MCP_ALLOW_WRITES !== "false",
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Failed to start SIBMS MCP server:", err.message);
  process.exit(1);
});
