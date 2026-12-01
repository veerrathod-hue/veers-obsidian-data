# Veer's Obsidian Data

Exports notes, books, and TV series from Veer's local Obsidian vault into JSON files consumed by `veerrathod-hue/personal-website`.

## Setup

```bash
npm install
```

Set your Obsidian vault path in `lib/utils.mjs` or pass `OBSIDIAN_VAULT_PATH`:

```powershell
$env:OBSIDIAN_VAULT_PATH="C:/Users/veerr/OneDrive/Documents/Obsidian Vault"
npm run export
```

## Obsidian Templates

Copy the markdown frontmatter templates from `templates/` into your Obsidian templates folder:

- `templates/Book.md` (`Category: Books`, `Status: Reading | Want to Read | Paused | Completed`)
- `templates/Series.md` (`Category: Series`, `Status: Watching | Want to Watch | Paused | Completed`)
- `templates/Digital Garden Note.md` (`Category: Digital Garden`, `Topic: ...`)

> Both English and German frontmatter keys are supported automatically.

## Book Covers Workflow

1. Put an image URL in `Cover` in a book note.
2. Run `npm run download:covers` to resize and store it locally inside `Attachments/Book Cover/` and populate `Local Cover`.
3. Run `npm run export` to copy covers to `output/book-covers/` and regenerate `output/*.json`.
4. Commit and push changes to `main`, then update the `data` submodule in `personal-website`:
   ```bash
   git submodule update --remote data
   ```
