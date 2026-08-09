/** True when an Ollama model name belongs to the Ministral family. */
export function isMinistralFamily(name: string): boolean {
  const base = name.split(":")[0]?.toLowerCase() ?? "";
  return base === "ministral" || base.startsWith("ministral-");
}

function exactOrTaggedMatch(installed: string, requested: string): boolean {
  return installed === requested || installed.startsWith(`${requested}:`);
}

function sameBaseModels(requested: string, installed: string[]): string[] {
  const base = requested.split(":")[0];
  if (!base) return [];

  return installed.filter((name) => name === base || name.startsWith(`${base}:`));
}

/**
 * Resolve the installed Ollama tag to use for chat.
 * Prefers the exact `OLLAMA_MODEL` value, then same-base variants, then any
 * installed `ministral:*` model when the request targets Ministral.
 */
export function resolveInstalledModel(
  requested: string,
  installed: string[],
): string | null {
  const trimmed = requested.trim();
  if (!trimmed || installed.length === 0) {
    return null;
  }

  if (installed.includes(trimmed)) {
    return trimmed;
  }

  const tagged = installed.find((name) => exactOrTaggedMatch(name, trimmed));
  if (tagged) {
    return tagged;
  }

  const sameBase = sameBaseModels(trimmed, installed);
  if (sameBase.length > 0) {
    sameBase.sort((a, b) => a.localeCompare(b));
    return sameBase[0];
  }

  if (isMinistralFamily(trimmed)) {
    const ministralModels = installed.filter(isMinistralFamily).sort((a, b) =>
      a.localeCompare(b)
    );
    if (ministralModels.length > 0) {
      return ministralModels[0];
    }
  }

  return null;
}

export function isModelPresent(requested: string, installed: string[]): boolean {
  return resolveInstalledModel(requested, installed) !== null;
}
