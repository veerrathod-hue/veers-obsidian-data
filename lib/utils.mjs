import { readFile, writeFile, mkdir } from "fs/promises";
import { glob } from "glob";
import matter from "gray-matter";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const VAULT_PATH =
    process.env.OBSIDIAN_VAULT_PATH ||
    "C:/Users/veerr/OneDrive/Documents/Obsidian Vault";

export const OUTPUT_PATH = join(__dirname, "../output");

/**
 * Get lastUpdated timestamp - preserves existing timestamp if data unchanged
 */
export async function getLastUpdated(filename, newData) {
    const outputPath = join(OUTPUT_PATH, filename);
    try {
        const existing = JSON.parse(await readFile(outputPath, "utf-8"));
        const { lastUpdated: _, count: __, ...existingData } = existing;
        const { lastUpdated: ___, count: ____, ...newDataOnly } = newData;

        if (JSON.stringify(existingData) === JSON.stringify(newDataOnly)) {
            return existing.lastUpdated;
        }
    } catch {
        // File doesn't exist or parse error - use new timestamp
    }
    return new Date().toISOString();
}

/**
 * Remove wikilink brackets from a value: "[[Some Text]]" -> "Some Text"
 */
export function cleanWikilinks(value) {
    if (value === null || value === undefined) {
        return value;
    }

    if (Array.isArray(value)) {
        return value.map(cleanWikilinks);
    }

    if (typeof value === "string") {
        return value.replace(/\[\[([^\]]+)\]\]/g, "$1").trim();
    }

    return value;
}

/**
 * Parse a markdown file and extract frontmatter
 */
export async function parseMarkdownFile(filePath) {
    const content = await readFile(filePath, "utf-8");
    const { data, content: body } = matter(content);
    return { data, body, filePath };
}

/**
 * Find all markdown files matching a glob pattern inside VAULT_PATH
 */
export async function findMarkdownFiles(pattern) {
    return glob(pattern, { cwd: VAULT_PATH, absolute: true });
}

/**
 * Filter files by Category/Kategorie value (supports English & German terms)
 */
export function hasCategory(data, ...acceptedNames) {
    const raw = data.Category ?? data.category ?? data.Kategorie ?? data.kategorie;
    if (!raw) return false;

    const values = Array.isArray(raw) ? raw : [raw];
    const normalizedAccepted = acceptedNames.map((n) => n.toLowerCase());

    return values.some((v) => {
        const cleaned = String(cleanWikilinks(v)).toLowerCase();
        return normalizedAccepted.some((name) => cleaned.includes(name));
    });
}

/**
 * Backwards-compatible alias
 */
export function hasKategorie(data, kategorie) {
    const aliases = {
        Bücher: ["Bücher", "Books", "Book"],
        Serien: ["Serien", "Series", "TV Series", "TV Shows"],
        "Digital Garden": ["Digital Garden", "Garden", "Notes"],
    };
    return hasCategory(data, ...(aliases[kategorie] || [kategorie]));
}

/**
 * Normalize English or German status values to the canonical bucket names
 * expected by the Astro frontend ("Aktiv", "Merkliste", "Pausiert", "Abgeschlossen").
 */
export function normalizeStatus(status) {
    const raw = Array.isArray(status) ? status[0] : status;
    if (!raw) return [];

    const cleaned = String(cleanWikilinks(raw)).toLowerCase().trim();

    if (["aktiv", "active", "reading", "currently reading", "watching", "currently watching", "in progress"].includes(cleaned)) {
        return ["Aktiv"];
    }
    if (["merkliste", "want to read", "want to watch", "watchlist", "wishlist", "to read", "to watch", "queued"].includes(cleaned)) {
        return ["Merkliste"];
    }
    if (["pausiert", "paused", "on hold", "dropped"].includes(cleaned)) {
        return ["Pausiert"];
    }
    if (["abgeschlossen", "completed", "finished", "done", "read", "watched"].includes(cleaned)) {
        return ["Abgeschlossen"];
    }

    return [String(cleanWikilinks(raw))];
}

/**
 * Map frontmatter keys (supports either a single source key or an array of fallback keys)
 * to normalized English JSON keys.
 */
export function translateKeys(data, keyMap) {
    const result = {};
    for (const [sourceKeys, targetKey] of Object.entries(keyMap)) {
        const candidates = sourceKeys.split("|");
        for (const candidate of candidates) {
            if (data[candidate] !== undefined) {
                result[targetKey] = cleanWikilinks(data[candidate]);
                break;
            }
        }
    }
    return result;
}

/**
 * Write JSON to output file
 */
export async function writeOutput(filename, data) {
    await mkdir(OUTPUT_PATH, { recursive: true });
    const outputPath = join(OUTPUT_PATH, filename);
    await writeFile(outputPath, JSON.stringify(data, null, 2) + "\n", "utf-8");
    return outputPath;
}
