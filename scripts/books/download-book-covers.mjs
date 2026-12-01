#!/usr/bin/env node

import { existsSync } from "fs";
import { mkdir, writeFile, readFile } from "fs/promises";
import { join, relative } from "path";
import matter from "gray-matter";
import sharp from "sharp";
import {
    findMarkdownFiles,
    parseMarkdownFile,
    hasCategory,
    VAULT_PATH,
} from "../../lib/utils.mjs";

const COVER_DIR = join(VAULT_PATH, "Attachments/Book Cover");
const args = process.argv.slice(2);
const dryRunMode = args.includes("--dry-run");

function sanitizeFilename(title, author) {
    const firstAuthor = Array.isArray(author) ? author[0] : author || "Unknown";
    const filename = `${title}-${firstAuthor}`
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 100);
    return `${filename}.jpg`;
}

async function updateBookFrontmatter(filepath, localCoverPath) {
    const content = await readFile(filepath, "utf-8");
    const { data, content: body } = matter(content);
    const relativePath = relative(VAULT_PATH, localCoverPath).replace(/\\/g, "/");

    if (data["Cover (lokal)"] !== undefined) {
        data["Cover (lokal)"] = relativePath;
    } else {
        data["Local Cover"] = relativePath;
    }
    data.Cover = "";

    const updated = matter.stringify(body, data);
    await writeFile(filepath, updated, "utf-8");
}

async function downloadCover(url, destinationPath) {
    const response = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.startsWith("image/")) {
        throw new Error(`Not an image (Content-Type: ${contentType})`);
    }

    let buffer = Buffer.from(await response.arrayBuffer());
    const originalSizeKB = buffer.length / 1024;
    if (buffer.length > 10 * 1024 * 1024) {
        throw new Error("Image too large (>10MB)");
    }

    await mkdir(COVER_DIR, { recursive: true });

    if (originalSizeKB > 100) {
        try {
            buffer = await sharp(buffer)
                .resize(600, 900, { fit: "inside", withoutEnlargement: true })
                .jpeg({ quality: 85 })
                .toBuffer();
        } catch (err) {
            console.warn(`    Warning: Optimization failed, keeping original (${err.message})`);
        }
    }

    await writeFile(destinationPath, buffer);
}

async function main() {
    console.log("Scanning Obsidian vault for book covers to download...");
    if (dryRunMode) console.log("(Dry run mode - no files will be written)");

    const files = await findMarkdownFiles("**/*.md");
    let downloaded = 0;

    for (const filePath of files) {
        const { data } = await parseMarkdownFile(filePath);
        if (!hasCategory(data, "Books", "Book", "Bücher")) continue;
        if (filePath.includes("Template") || filePath.includes("templates")) continue;

        const coverUrl = data.Cover ?? data.cover;
        const localCover = data["Local Cover"] ?? data["Cover (lokal)"];
        if (!coverUrl || !String(coverUrl).startsWith("http") || localCover) continue;

        const title = data.Title ?? data.title ?? data.Titel ?? "book";
        const author = data.Author ?? data.author ?? data.Autor ?? "unknown";
        const filename = sanitizeFilename(title, author);
        const dest = join(COVER_DIR, filename);

        console.log(`Downloading cover for "${title}" -> ${filename}`);
        if (!dryRunMode) {
            try {
                if (!existsSync(dest)) {
                    await downloadCover(coverUrl, dest);
                }
                await updateBookFrontmatter(filePath, dest);
                downloaded++;
            } catch (err) {
                console.error(`  Failed: ${err.message}`);
            }
        }
    }

    console.log(`Done. Downloaded ${downloaded} cover(s).`);
}

main().catch(console.error);
