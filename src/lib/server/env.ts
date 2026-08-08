export function getEnv(name: string): string | undefined {
  if (typeof process !== "undefined" && process.env[name]) {
    return process.env[name];
  }

  if (typeof Deno !== "undefined") {
    return Deno.env.get(name);
  }

  return undefined;
}
