import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { getEnv } from "$lib/server/env";
import { isStalePublishedAsset } from "$lib/server/publish/assets";
import type { PublishStatus } from "$lib/types";
import { Client, FTPError } from "basic-ftp";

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

async function connectFtp(
  config: FtpConfig,
  log: (line: string) => void,
): Promise<Client> {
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

  return client;
}

function isMissingRemoteFileError(error: unknown): boolean {
  if (error instanceof FTPError && error.code === 550) return true;

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return message.includes("can't check for file existence") ||
      message.includes("not found") ||
      message.includes("no such file");
  }

  return false;
}

async function downloadWithClient(
  client: Client,
  remoteName: string,
  localPath: string,
  log: (line: string) => void,
): Promise<boolean> {
  mkdirSync(dirname(localPath), { recursive: true });

  try {
    await client.downloadTo(localPath, remoteName);
    log(`Downloaded ${remoteName} → ${localPath}`);
    return true;
  } catch (error) {
    if (isMissingRemoteFileError(error)) {
      log(`Remote file not found: ${remoteName}`);
      return false;
    }
    throw error;
  }
}

export async function downloadRemoteFile(
  remoteName: string,
  localPath: string,
  onLog?: (line: string) => void,
  existingClient?: Client,
): Promise<boolean> {
  const log = onLog ?? (() => {});

  if (existingClient) {
    return downloadWithClient(existingClient, remoteName, localPath, log);
  }

  const config = loadFtpConfig();
  log(
    `Downloading ${remoteName} from ${config.host}${config.remotePath}...`,
  );

  const client = await connectFtp(config, log);

  try {
    return await downloadWithClient(client, remoteName, localPath, log);
  } finally {
    await client.close();
    log("FTP connection closed.");
  }
}

async function removeStaleRemoteAssets(
  client: Client,
  keepFilenames: Set<string>,
  log: (line: string) => void,
): Promise<number> {
  const entries = await client.list();
  let removed = 0;

  for (const entry of entries) {
    if (entry.type !== 1) continue;
    if (!isStalePublishedAsset(entry.name, keepFilenames)) continue;

    await client.remove(entry.name);
    log(`  ✕ ${entry.name}`);
    removed++;
  }

  return removed;
}

async function uploadDirectoryWithClient(
  client: Client,
  localDir: string,
  log: (line: string) => void,
  keepFilenames?: Set<string>,
): Promise<number> {
  if (keepFilenames) {
    const removed = await removeStaleRemoteAssets(client, keepFilenames, log);
    if (removed > 0) {
      log(`Removed ${removed} stale remote asset file(s).`);
    }
  }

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

  return files.length;
}

async function uploadDirectory(
  localDir: string,
  config: FtpConfig,
  log: (line: string) => void,
  existingClient?: Client,
  keepFilenames?: Set<string>,
): Promise<number> {
  if (existingClient) {
    return uploadDirectoryWithClient(
      existingClient,
      localDir,
      log,
      keepFilenames,
    );
  }

  const client = await connectFtp(config, log);

  try {
    return await uploadDirectoryWithClient(client, localDir, log, keepFilenames);
  } finally {
    await client.close();
    log("FTP connection closed.");
  }
}

export async function withFtpConnection<T>(
  log: (line: string) => void,
  fn: (client: Client, config: FtpConfig) => Promise<T>,
): Promise<T> {
  log("=== FTP ===");
  auditFtpEnv(log);

  const config = loadFtpConfig();
  log(
    `Using FTP_HOST=${config.host}, FTP_PORT=${config.port}, FTP_REMOTE_PATH=${config.remotePath}`,
  );

  const client = await connectFtp(config, log);

  try {
    return await fn(client, config);
  } finally {
    await client.close();
    log("FTP connection closed.");
  }
}

export async function publishSite(
  localDir: string,
  onLog?: (line: string) => void,
  existingClient?: Client,
  keepFilenames?: Set<string>,
): Promise<{ uploadedFiles: number; status: PublishStatus }> {
  const lines: string[] = [];
  const log = (line: string) => {
    lines.push(line);
    onLog?.(line);
  };

  if (!existingClient) {
    log("=== FTP upload ===");
    auditFtpEnv(log);
  } else {
    log("=== FTP upload ===");
  }

  try {
    const config = loadFtpConfig();
    if (!existingClient) {
      log(
        `Using FTP_HOST=${config.host}, FTP_PORT=${config.port}, FTP_REMOTE_PATH=${config.remotePath}`,
      );
    }

    const uploadedFiles = await uploadDirectory(
      localDir,
      config,
      log,
      existingClient,
      keepFilenames,
    );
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
