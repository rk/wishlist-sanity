import type { PublishStatus } from "$lib/types";

export interface PublishResult {
  ok: boolean;
  message: string;
  itemCount: number;
  uploadedFiles: number;
  status: PublishStatus;
}

export async function publishWishlists(
  onLog?: (line: string) => void,
): Promise<PublishResult> {
  const lines: string[] = [];
  const log = (line: string) => {
    lines.push(line);
    onLog?.(line);
  };

  log("=== Publish ===");

  try {
    const { withFtpConnection, publishSite } = await import(
      "$lib/server/publish/ftp"
    );
    const { syncPurchases } = await import("$lib/server/publish/sync-purchases");
    const { buildStaticSite } = await import("$lib/server/publish/build");

    return await withFtpConnection(log, async (client) => {
      const sync = await syncPurchases(log, client);
      if (!sync.ok) {
        return {
          ok: false,
          message: sync.summary,
          itemCount: 0,
          uploadedFiles: 0,
          status: {
            ok: false,
            summary: sync.summary,
            lines,
          },
        };
      }

      log("Building static site...");
      const build = await buildStaticSite();
      log(`Built ${build.itemCount} item(s) → ${build.outputDir}`);

      const upload = await publishSite(
        build.outputDir,
        log,
        client,
        build.keepFilenames,
      );

      const ok = upload.status.ok;
      const message = ok
        ? `Published ${build.itemCount} items (${upload.uploadedFiles} files uploaded).`
        : upload.status.summary;

      if (ok) {
        log("");
        log(`SUCCESS: ${message}`);
      }

      return {
        ok,
        message,
        itemCount: build.itemCount,
        uploadedFiles: upload.uploadedFiles,
        status: {
          ok,
          summary: message,
          lines,
        },
      };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Publish failed.";
    log(`ERROR: ${message}`);
    if (error instanceof Error && error.stack) {
      log(error.stack);
    }

    return {
      ok: false,
      message,
      itemCount: 0,
      uploadedFiles: 0,
      status: {
        ok: false,
        summary: message,
        lines,
      },
    };
  }
}
