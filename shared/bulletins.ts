export interface ParsedBulletinBlock {
  id: string;
  title: string;
  links: Array<{ label: string; url: string }>;
  body: string;
}

export function parseBulletinBlock(raw: string): ParsedBulletinBlock | null {
  const lines = raw.split(/\r?\n/);
  let id = '';
  let title = '';
  const links: Array<{ label: string; url: string }> = [];
  let bodyStart = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      bodyStart = i + 1;
      break;
    }
    if (line.startsWith('id:')) {
      id = line.slice(3).trim();
    } else if (line.startsWith('title:')) {
      title = line.slice(6).trim();
    } else if (line.startsWith('link:') || line.startsWith('links:')) {
      const rest = line.slice(line.indexOf(':') + 1).trim();
      for (const part of rest.split(/\s*,\s*/)) {
        if (!part) continue;
        links.push({ label: part.replace(/^https?:\/\//, ''), url: part });
      }
    }
  }

  const body = lines.slice(bodyStart).join('\n').trim();
  if (!id || !title) return null;
  return { id, title, links, body };
}
