export default {
  outputFileTracingRoot: process.cwd(),
  agentRules: false,
  experimental: { cpus: 2, agentUpgrade: false },
  serverExternalPackages: ["stripe", "@neondatabase/serverless"],
  async rewrites() {
    return {
      beforeFiles: [
        {
          source:
            "/:view(login|signup|discover|dashboard|library|products|sales|checkout)",
          destination: "/store?view=:view",
        },
        { source: "/l/:id", destination: "/store?view=product&id=:id" },
        { source: "/products/:id", destination: "/store?view=edit&id=:id" },
      ],
    };
  },
};
