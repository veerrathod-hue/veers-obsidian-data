#!/usr/bin/env node

import { pathToFileURL } from "url";
import {
    findMarkdownFiles,
    parseMarkdownFile,
    hasCategory,
    translateKeys,
    normalizeStatus,
    writeOutput,
    getLastUpdated,
} from "./lib/utils.mjs";

const KEY_MAP = {
    "Title|title|Titel": "title",
    "Season|season|Staffel": "season",
    "Genre|genre": "genre",
    "Director|director|Regisseur": "director",
    "Rating|rating|Bewertung": "rating",
    "IMDB Score|imdbScore|scoreImdb": "imdbScore",
    "Cast|cast": "cast",
    "Cover|cover": "cover",
    "Released|released|Erschienen": "released",
    "Finished|finished|Beendet": "finished",
    "Added|added|Hinzugefügt": "added",
    "Favorite|favorite|Favorit": "favorite",
};

export async function exportSeries() {
    console.log("Exporting series...");

    const files = await findMarkdownFiles("**/*.md");
    const series = [];

    for (const filePath of files) {
        try {
            const { data } = await parseMarkdownFile(filePath);

            if (!hasCategory(data, "Series", "TV Series", "TV Shows", "Serien")) continue;
            if (filePath.includes("Template") || filePath.includes("templates")) continue;

            const show = translateKeys(data, KEY_MAP);
            show.status = normalizeStatus(data.Status ?? data.status);

            if (show.genre && !Array.isArray(show.genre)) {
                show.genre = [show.genre];
            }
            if (show.director && !Array.isArray(show.director)) {
                show.director = [show.director];
            }
            if (show.cast && !Array.isArray(show.cast)) {
                show.cast = [show.cast];
            }
            if (show.rating !== undefined && show.rating !== "" && show.rating !== null) {
                const parsed = parseFloat(show.rating);
                show.rating = isNaN(parsed) ? show.rating : parsed;
            }
            if (show.imdbScore !== undefined && show.imdbScore !== "" && show.imdbScore !== null) {
                const parsed = parseFloat(show.imdbScore);
                show.imdbScore = isNaN(parsed) ? show.imdbScore : parsed;
            }
            if (show.season !== undefined && show.season !== "" && show.season !== null) {
                const parsed = parseInt(show.season, 10);
                show.season = isNaN(parsed) ? show.season : parsed;
            }

            series.push(show);
        } catch (err) {
            console.error(`  Error processing ${filePath}: ${err.message}`);
        }
    }

    const aktiv = [];
    const merkliste = [];
    const pausiert = [];
    const abgeschlossen = {};

    for (const show of series) {
        const status = show.status?.[0] || "";

        if (status === "Aktiv") {
            aktiv.push(show);
        } else if (status === "Merkliste") {
            merkliste.push(show);
        } else if (status === "Pausiert") {
            pausiert.push(show);
        } else if (status === "Abgeschlossen") {
            const finishedDate = show.finished ? new Date(show.finished) : null;
            const year =
                finishedDate && !isNaN(finishedDate.getTime())
                    ? String(finishedDate.getFullYear())
                    : "unknown";

            if (!abgeschlossen[year]) {
                abgeschlossen[year] = [];
            }
            abgeschlossen[year].push(show);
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
        lastUpdated: await getLastUpdated("series.json", dataForComparison),
        count: series.length,
        ...dataForComparison,
    };

    const outputPath = await writeOutput("series.json", output);
    console.log(`  Exported ${series.length} series to ${outputPath}`);
    return output;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    exportSeries().catch(console.error);
}
