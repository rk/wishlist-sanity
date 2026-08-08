import { buildStaticSite } from "../src/lib/server/publish/build.ts";
import { publishSite } from "../src/lib/server/publish/ftp.ts";

const build = await buildStaticSite();
console.log(`Built ${build.itemCount} items to ${build.outputDir}`);

const upload = await publishSite(build.outputDir, undefined, undefined, build.keepFilenames);
console.log(`Uploaded ${upload.uploadedFiles} files via FTP`);
