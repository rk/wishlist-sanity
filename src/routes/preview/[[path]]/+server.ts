import { servePreviewAsset } from "$lib/server/publish/preview";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ params }) => {
  return servePreviewAsset(params.path ?? "index.html");
};
