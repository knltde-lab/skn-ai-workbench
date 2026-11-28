// Cloudflare Workers Static Assets Entry Script
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Simple API healthcheck endpoint
    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({
        status: "ok",
        app: "SKN Electronic B2B AI Customer Workbench",
        deployed_at: new Date().toISOString()
      }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    // Pass through all static assets to Cloudflare Workers Static Assets engine
    return env.ASSETS.fetch(request);
  }
};
