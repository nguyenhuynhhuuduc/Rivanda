import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  // Railway keeps the environment name `staging` during the public beta. The
  // explicit release switch is the source of truth for whether indexing is
  // allowed; a non-public staging deployment remains fully disallowed.
  if (process.env.APP_ENV === "staging" && process.env.PUBLIC_BETA !== "true") {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/cyber-lab", "/admin", "/account", "/api/", "/login", "/register", "/reset-password"] }],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
