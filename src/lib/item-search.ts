function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildItemSearchMatcher(
  query: string,
): (title: string) => boolean {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return () => true;
  }

  const chars = [...normalizedQuery];
  const exact = escapeRegex(normalizedQuery);
  const fuzzy = chars.map((char) => escapeRegex(char)).join(".*");
  const pattern = exact === fuzzy ? exact : `${exact}|${fuzzy}`;
  const regex = new RegExp(pattern, "iu");

  return (title: string) => regex.test(title);
}
