export function offsetToLine(content: string, offset: number): number {
  if (offset <= 0) return 1;
  return content.slice(0, offset).split(/\r?\n/).length;
}

export function findTokenOffset(content: string, raw: string, searchFrom: number): number {
  const index = content.indexOf(raw, searchFrom);
  return index >= 0 ? index : searchFrom;
}
