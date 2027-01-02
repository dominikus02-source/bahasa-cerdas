/** Presentation filter: undefined means legacy discovery, [] means no items. */
export function isAudienceCatalogItem(id: string, allowedGameIds?: readonly string[]): boolean {
  return allowedGameIds === undefined || allowedGameIds.includes(id);
}
export function isAudienceGameLink(href: string, allowedGameIds?: readonly string[]): boolean {
  if (allowedGameIds === undefined) return true;
  const match = href.match(/^\/arena\/game\/([^/?#]+)(?:[/?#]|$)/);
  return !match || isAudienceCatalogItem(match[1], allowedGameIds);
}
