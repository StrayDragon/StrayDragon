import { XMLParser, XMLValidator } from "fast-xml-parser";

export class ArtValidationError extends Error {
  readonly stage = "art";
  readonly slotKey: string;
  readonly filePath: string;

  constructor(message: string, slotKey: string, filePath: string) {
    super(message);
    this.name = "ArtValidationError";
    this.slotKey = slotKey;
    this.filePath = filePath;
  }
}

export interface SanitizedArtSvg {
  viewBox: string;
  innerMarkup: string;
}

const FORBIDDEN_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "applet",
  "link",
  "meta",
  "audio",
  "video",
]);

const ALLOWED_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

function isSafeHrefValue(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.startsWith("#")) return true;
  if (ALLOWED_DATA_IMAGE_REGEX.test(trimmed)) return true;
  return false;
}

function checkCssOrAttrForExternalUrls(
  value: string,
  slotKey: string,
  filePath: string,
  context: string,
): void {
  const lower = value.toLowerCase();
  if (lower.includes("@import")) {
    throw new ArtValidationError(
      `[art/${slotKey}] 禁止使用 @import 外部样式 (${filePath})`,
      slotKey,
      filePath,
    );
  }
  if (lower.includes("javascript:")) {
    throw new ArtValidationError(
      `[art/${slotKey}] 禁止使用 javascript: 协议 (${filePath})`,
      slotKey,
      filePath,
    );
  }

  const urlRegex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  for (const match of value.matchAll(urlRegex)) {
    const target = (match[2] ?? "").trim();
    if (!target.startsWith("#")) {
      throw new ArtValidationError(
        `[art/${slotKey}] ${context} 包含外部 url() 引用 "${target}" (${filePath})`,
        slotKey,
        filePath,
      );
    }
  }
}

function walkAndValidateNode(node: unknown, slotKey: string, filePath: string): void {
  if (Array.isArray(node)) {
    for (const item of node) {
      walkAndValidateNode(item, slotKey, filePath);
    }
    return;
  }
  if (typeof node !== "object" || node === null) return;

  const record = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (key === ":@") {
      const attrs = value as Record<string, unknown>;
      for (const [attrKey, attrVal] of Object.entries(attrs)) {
        const cleanAttr = attrKey.replace(/^@_/, "").toLowerCase();
        const strVal = String(attrVal ?? "");

        if (cleanAttr.startsWith("on")) {
          throw new ArtValidationError(
            `[art/${slotKey}] 禁止事件属性 "${cleanAttr}" (${filePath})`,
            slotKey,
            filePath,
          );
        }
        if (cleanAttr === "href" || cleanAttr === "xlink:href" || cleanAttr === "src") {
          if (!isSafeHrefValue(strVal)) {
            throw new ArtValidationError(
              `[art/${slotKey}] 禁止外部资源引用 ${cleanAttr}="${strVal}" (${filePath})`,
              slotKey,
              filePath,
            );
          }
        }
        checkCssOrAttrForExternalUrls(strVal, slotKey, filePath, `属性 ${cleanAttr}`);
      }
      continue;
    }

    if (key === "#text" || key === "#cdata" || key === "#comment") {
      continue;
    }

    const tagName = key.toLowerCase();
    if (FORBIDDEN_TAGS.has(tagName)) {
      throw new ArtValidationError(
        `[art/${slotKey}] 禁止包含 <${tagName}> 元素 (${filePath})`,
        slotKey,
        filePath,
      );
    }

    if (tagName === "style") {
      const styleText = JSON.stringify(value);
      checkCssOrAttrForExternalUrls(styleText, slotKey, filePath, "<style>");
    }

    walkAndValidateNode(value, slotKey, filePath);
  }
}

function rewriteIdsDeterministically(markup: string, idPrefix: string): string {
  const ids = new Set<string>();
  for (const match of markup.matchAll(/\bid="([^"]+)"/g)) {
    if (match[1]) ids.add(match[1]);
  }
  if (ids.size === 0) return markup;

  const sortedIds = [...ids].sort((a, b) => b.length - a.length);
  let out = markup;
  for (const id of sortedIds) {
    const escaped = id.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
    const nextId = `${idPrefix}${id}`;
    out = out.replace(new RegExp(`\\bid="${escaped}"`, "g"), `id="${nextId}"`);
    out = out.replace(new RegExp(`url\\(#${escaped}\\)`, "g"), `url(#${nextId})`);
    out = out.replace(new RegExp(`((?:xlink:)?href)="#${escaped}"`, "g"), `$1="#${nextId}"`);
  }
  return out;
}

export function sanitizeArtSvg(
  rawSvg: string,
  options: { slotKey: string; filePath: string; idPrefix: string },
): SanitizedArtSvg {
  const { slotKey, filePath, idPrefix } = options;
  const trimmed = rawSvg.trim();
  if (!trimmed) {
    throw new ArtValidationError(`[art/${slotKey}] SVG 文件为空 (${filePath})`, slotKey, filePath);
  }

  const valid = XMLValidator.validate(trimmed);
  if (valid !== true) {
    throw new ArtValidationError(
      `[art/${slotKey}] SVG XML 格式损坏 (${filePath}): ${valid.err.msg}`,
      slotKey,
      filePath,
    );
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    preserveOrder: true,
    allowBooleanAttributes: true,
    parseTagValue: false,
    parseAttributeValue: false,
  });

  const parsed = parser.parse(trimmed) as Array<Record<string, unknown>>;
  const svgNode = parsed.find((n) => Object.hasOwn(n, "svg"));
  if (!svgNode) {
    throw new ArtValidationError(
      `[art/${slotKey}] 根元素必须为 <svg> (${filePath})`,
      slotKey,
      filePath,
    );
  }

  walkAndValidateNode(parsed, slotKey, filePath);

  const openMatch = trimmed.match(/<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i);
  if (!openMatch) {
    throw new ArtValidationError(
      `[art/${slotKey}] 无法提取 <svg> 内容 (${filePath})`,
      slotKey,
      filePath,
    );
  }

  const rootAttrs = openMatch[1] ?? "";
  const rawInner = (openMatch[2] ?? "").trim();

  const viewBoxMatch = rootAttrs.match(/\bviewBox="([^"]+)"/i);
  let viewBox = viewBoxMatch?.[1]?.trim();
  if (!viewBox) {
    const wMatch = rootAttrs.match(/\bwidth="([0-9.]+)/i);
    const hMatch = rootAttrs.match(/\bheight="([0-9.]+)/i);
    const w = wMatch?.[1] ?? "100";
    const h = hMatch?.[1] ?? "100";
    viewBox = `0 0 ${w} ${h}`;
  }

  const innerMarkup = rewriteIdsDeterministically(rawInner, idPrefix);
  return { viewBox, innerMarkup };
}
