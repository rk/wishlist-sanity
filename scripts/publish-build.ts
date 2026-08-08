import { buildStaticSite } from "../src/lib/server/publish/build.ts";

const result = await buildStaticSite();
console.log(`Built ${result.itemCount} items to ${result.outputDir}`);
