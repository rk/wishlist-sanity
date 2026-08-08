import { publishWishlists } from "$lib/server/publish/run-publish";
import type { RequestHandler } from "./$types";

type StreamMessage =
  | { type: "log"; line: string }
  | {
    type: "done";
    ok: boolean;
    summary: string;
    itemCount: number;
    uploadedFiles: number;
  };

export const POST: RequestHandler = async () => {
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const send = (message: StreamMessage) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
      };

      const log = (line: string) => {
        send({ type: "log", line });
      };

      try {
        const result = await publishWishlists(log);
        send({
          type: "done",
          ok: result.ok,
          summary: result.message,
          itemCount: result.itemCount,
          uploadedFiles: result.uploadedFiles,
        });
      } catch (error) {
        const summary = error instanceof Error
          ? error.message
          : "Publish failed.";
        log(`ERROR: ${summary}`);
        send({
          type: "done",
          ok: false,
          summary,
          itemCount: 0,
          uploadedFiles: 0,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
};
