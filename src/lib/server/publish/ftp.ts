import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { getEnv } from "$lib/server/env";
import type { PublishStatus } from "$lib/types";
import { Client } from "basic-ftp";

export interface FtpConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  remotePath: string;
  secure: boolean;
}

function envStatus(name: string): string {
  const processValue =
    typeof process !== "undefined" ? process.env[name] : undefined;
  const denoValue = typeof Deno !== "undefined" ? Deno.env.get(name) : undefined;
  const value = getEnv(name);

  if (value === undefined) {
    const hints: string[] = [];
    if (processValue !== undefined) hints.push("process.env present but empty");
    if (denoValue !== undefined) hints.push("Deno.env present but empty");
    if (hints.length === 0) {
      hints.push("not found in process.env or Deno.env");
    }
    return `missing (${hints.join("; ")})`;
  }

  if (value === "") return "EMPTY string";

  if (name.includes("PASSWORD")) return "set (hidden)";

  return `set (${value})`;
}

function auditFtpEnv(log: (line: string) => void): void {
  log("Environment check:");
  log(`  Runtime: ${typeof Deno !== "undefined" ? "Deno" : "Node"}`);
  log(`  FTP_HOST: ${envStatus("FTP_HOST")}`);
  log(`  FTP_PORT: ${envStatus("FTP_PORT")}`);
  log(`  FTP_USER: ${envStatus("FTP_USER")}`);
  log(`  FTP_PASSWORD: ${envStatus("FTP_PASSWORD")}`);
  log(`  FTP_REMOTE_PATH: ${envStatus("FTP_REMOTE_PATH")}`);
  log(`  FTP_SECURE: ${envStatus("FTP_SECURE")}`);
  log(
    "  Tip: run dev with .env loaded (deno task dev uses --env). Restart after editing .env.",
  );
}

export function loadFtpConfig(): FtpConfig {
  const host = getEnv("FTP_HOST");
  const user = getEnv("FTP_USER");
  const password = getEnv("FTP_PASSWORD");

  if (!host || !user || !password) {
    throw new Error(
      "Missing FTP_HOST, FTP_USER, or FTP_PASSWORD in environment",
    );
  }

  return {
    host,
    port: Number(getEnv("FTP_PORT") ?? "21"),
    user,
    password,
    remotePath: getEnv("FTP_REMOTE_PATH") ?? "/",
    secure: (getEnv("FTP_SECURE") ?? "false").toLowerCase() === "true",
  };
}

function walkFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }

  return files;
}

async function uploadDirectory(
  localDir: string,
  config: FtpConfig,
  log: (line: string) => void,
): Promise<number> {
  const client = new Client();
  client.ftp.verbose = false;

  log(
    `Connecting to ${config.host}:${config.port} as ${config.user} (secure=${config.secure})...`,
  );
  await client.access({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    secure: config.secure,
  });
  log("Connected.");

  log(`Ensuring remote directory ${config.remotePath}...`);
  await client.ensureDir(config.remotePath);
  await client.cd(config.remotePath);
  log(`Remote cwd: ${config.remotePath}`);

  const files = walkFiles(localDir);
  log(`Uploading ${files.length} file(s) from ${localDir}...`);

  for (const file of files) {
    const remoteRelative = relative(localDir, file).replaceAll("\\", "/");
    const remoteDir = remoteRelative.includes("/")
      ? remoteRelative.slice(0, remoteRelative.lastIndexOf("/"))
      : ".";

    await client.ensureDir(remoteDir);
    await client.uploadFrom(file, remoteRelative);
    log(`  ↑ ${remoteRelative}`);
  }

  await client.close();
  log("FTP connection closed.");
  return files.length;
}

export async function publishSite(
  localDir: string,
  onLog?: (line: string) => void,
): Promise<{ uploadedFiles: number; status: PublishStatus }> {
  const lines: string[] = [];
  const log = (line: string) => {
    lines.push(line);
    onLog?.(line);
  };

  log("=== FTP upload ===");
  auditFtpEnv(log);

  try {
    const config = loadFtpConfig();
    log(
      `Using FTP_HOST=${config.host}, FTP_PORT=${config.port}, FTP_REMOTE_PATH=${config.remotePath}`,
    );

    const uploadedFiles = await uploadDirectory(localDir, config, log);
    const summary = `Uploaded ${uploadedFiles} file(s) to ${config.host}${config.remotePath}`;

    return {
      uploadedFiles,
      status: { ok: true, summary, lines },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Publish failed.";
    log(`ERROR: ${message}`);
    if (error instanceof Error && error.stack) {
      log(error.stack);
    }

    return {
      uploadedFiles: 0,
      status: { ok: false, summary: message, lines },
    };
  }
}
