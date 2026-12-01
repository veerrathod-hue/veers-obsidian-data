#!/usr/bin/env node

import { copyFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join, basename, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import {
    findMarkdownFiles,
    parseMarkdownFile,
    hasCategory,
    translateKeys,
    normalizeStatus,
    writeOutput,
    getLastUpdated,
    VAULT_PATH,
} from "./lib/utils.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const COVERS_DIR = join(__dirname, "output", "book-covers");
const COVER_URL_BASE = "book-covers";

const KEY_MAP = {
    "Title|title|Titel": "title",
    "Author|author|Autor": "author",
    "Pages|pages|Seiten": "pages",
    "Published|published|Erschienen": "published",
    "Cover|cover": "cover",
    "Local Cover|localCover|Cover (lokal)": "coverLocal",
    "ISBN|isbn": "isbn",
    "Publisher|publisher|Verlag": "publisher",
    "Genre|genre": "genre",
    "Finished|finished|Beendet": "finished",
    "Rating|rating|Bewertung": "rating",
    "Added|added|Hinzugefügt": "added",
    "Spine Color|spineColor|Farbe Buchrücken": "spineColor",
    "Text Color|textColor|Farbe Text": "textColor",
};

export async function exportBooks() {
    console.log("Exporting books...");

    const files = await findMarkdownFiles("**/*.md");
    const books = [];

    for (const filePath of files) {
        try {
            const { data } = await parseMarkdownFile(filePath);

            if (!hasCategory(data, "Books", "Book", "Bücher")) continue;
            if (filePath.includes("Template") || filePath.includes("templates")) continue;

            const book = translateKeys(data, KEY_MAP);
            book.status = normalizeStatus(data.Status ?? data.status);

            if (book.author && !Array.isArray(book.author)) {
                book.author = [book.author];
            }
            if (book.genre && !Array.isArray(book.genre)) {
                book.genre = [book.genre];
            }
            if (book.pages !== undefined && book.pages !== "") {
                const parsed = parseInt(book.pages, 10);
                book.pages = isNaN(parsed) ? book.pages : parsed;
            }
            if (book.rating !== undefined && book.rating !== "" && book.rating !== null) {
                const parsed = parseFloat(book.rating);
                book.rating = isNaN(parsed) ? book.rating : parsed;
            }

            if (book.coverLocal) {
                try {
                    const sourcePath = join(VAULT_PATH, book.coverLocal);
                    const filename = basename(book.coverLocal);
                    const destPath = join(COVERS_DIR, filename);

                    await mkdir(COVERS_DIR, { recursive: true });

                    if (existsSync(sourcePath)) {
                        await copyFile(sourcePath, destPath);
                        book.cover = `${COVER_URL_BASE}/${filename}`;
                    } else {
                        console.warn(`  Warning: Cover file not found: ${sourcePath}`);
                        book.cover = book.cover || null;
                    }
                } catch (error) {
                    console.error(`  Error copying cover for ${book.title}: ${error.message}`);
                    book.cover = book.cover || null;
                }
                delete book.coverLocal;
            } else {
                book.cover = book.cover || null;
                delete book.coverLocal;
            }

            books.push(book);
        } catch (err) {
            console.error(`  Error processing ${filePath}: ${err.message}`);
        }
    }

    const aktiv = [];
    const merkliste = [];
    const pausiert = [];
    const abgeschlossen = {};

    for (const book of books) {
        const status = book.status?.[0] || "";

        if (status === "Aktiv") {
            aktiv.push(book);
        } else if (status === "Merkliste") {
            merkliste.push(book);
        } else if (status === "Pausiert") {
            pausiert.push(book);
        } else if (status === "Abgeschlossen") {
            const finishedDate = book.finished ? new Date(book.finished) : null;
            const year =
                finishedDate && !isNaN(finishedDate.getTime())
                    ? String(finishedDate.getFullYear())
                    : "unknown";

            if (!abgeschlossen[year]) {
                abgeschlossen[year] = [];
            }
            abgeschlossen[year].push(book);
        }
    }

    const sortByFinished = (a, b) => {
        const aDate = a.finished ? String(a.finished) : "";
        const bDate = b.finished ? String(b.finished) : "";
        if (!aDate && !bDate) return 0;
        if (!aDate) return 1;
        if (!bDate) return -1;
        return bDate.localeCompare(aDate);
    };

    aktiv.sort(sortByFinished);
    merkliste.sort(sortByFinished);
    pausiert.sort(sortByFinished);

    for (const year of Object.keys(abgeschlossen)) {
        abgeschlossen[year].sort(sortByFinished);
    }

    const sortedAbgeschlossen = {};
    Object.keys(abgeschlossen)
        .sort((a, b) => b.localeCompare(a))
        .forEach((year) => {
            sortedAbgeschlossen[year] = abgeschlossen[year];
        });

    const dataForComparison = {
        aktiv,
        merkliste,
        pausiert,
        abgeschlossen: sortedAbgeschlossen,
    };

    const output = {
        lastUpdated: await getLastUpdated("books.json", dataForComparison),
        count: books.length,
        ...dataForComparison,
    };

    const outputPath = await writeOutput("books.json", output);
    console.log(`  Exported ${books.length} books to ${outputPath}`);
    return output;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    exportBooks().catch(console.error);
}
