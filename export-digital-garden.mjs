#!/usr/bin/env node

import { basename } from "path";
import { pathToFileURL } from "url";
import {
    findMarkdownFiles,
    parseMarkdownFile,
    hasCategory,
    translateKeys,
    writeOutput,
    getLastUpdated,
} from "./lib/utils.mjs";

const KEY_MAP = {
    "Topic|topic|Thema|thema": "thema",
    "Description|description": "description",
    "Created|created|Hinzugefügt": "created",
    "Edited|Updated|edited|updated|Bearbeitet": "edited",
};

function slugify(filename) {
    return filename
        .replace(/\.md$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function getTitleFromPath(filePath) {
    return basename(filePath, ".md");
}

export async function exportDigitalGarden() {
    console.log("Exporting Digital Garden notes...");

    const files = await findMarkdownFiles("**/*.md");
    const notes = [];

    for (const filePath of files) {
        try {
            const { data, body } = await parseMarkdownFile(filePath);

            if (!hasCategory(data, "Digital Garden", "Garden")) continue;
            if (filePath.includes("Template") || filePath.includes("templates")) continue;

            const note = translateKeys(data, KEY_MAP);
            note.title = data.Title || data.title || getTitleFromPath(filePath);
            note.slug = slugify(basename(filePath));
            note.content = body.trim();

            notes.push(note);
        } catch (err) {
            console.error(`  Error processing ${filePath}: ${err.message}`);
        }
    }

    const byThema = {};
    for (const note of notes) {
        const thema = note.thema || "Uncategorized";
        if (!byThema[thema]) {
            byThema[thema] = [];
        }
        byThema[thema].push(note);
    }

    const sortByEdited = (a, b) => {
        const aDate = a.edited ? String(a.edited) : "";
        const bDate = b.edited ? String(b.edited) : "";
        if (!aDate && !bDate) return 0;
        if (!aDate) return 1;
        if (!bDate) return -1;
        return bDate.localeCompare(aDate);
    };

    for (const thema of Object.keys(byThema)) {
        byThema[thema].sort(sortByEdited);
    }

    const sortedByThema = {};
    Object.keys(byThema)
        .sort((a, b) => a.localeCompare(b))
        .forEach((thema) => {
            sortedByThema[thema] = byThema[thema];
        });

    const output = {
        lastUpdated: await getLastUpdated("digital-garden.json", sortedByThema),
        count: notes.length,
        ...sortedByThema,
    };

    const outputPath = await writeOutput("digital-garden.json", output);
    console.log(`  Exported ${notes.length} Digital Garden notes to ${outputPath}`);
    return output;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    exportDigitalGarden().catch(console.error);
}
