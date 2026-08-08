import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { getEnv } from "$lib/server/env";
import { Client } from "basic-ftp";

export interface FtpConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  remotePath: string;
  secure: boolean;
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

export async function uploadDirectory(
  localDir: string,
  config: FtpConfig,
): Promise<number> {
  const client = new Client();
  client.ftp.verbose = false;

  await client.access({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    secure: config.secure,
  });

  await client.ensureDir(config.remotePath);
  await client.cd(config.remotePath);

  const files = walkFiles(localDir);
  for (const file of files) {
    const remoteRelative = relative(localDir, file).replaceAll("\\", "/");
    const remoteDir = remoteRelative.includes("/")
      ? remoteRelative.slice(0, remoteRelative.lastIndexOf("/"))
      : ".";

    await client.ensureDir(remoteDir);
    await client.uploadFrom(file, remoteRelative);
  }

  await client.close();
  return files.length;
}

export async function publishSite(
  localDir: string,
): Promise<{ uploadedFiles: number }> {
  const config = loadFtpConfig();
  const uploadedFiles = await uploadDirectory(localDir, config);
  return { uploadedFiles };
}
