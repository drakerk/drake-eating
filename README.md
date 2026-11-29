# Kitchen

Recipes, groceries, macros and a fasting timer. It's a small phone app hosted on GitHub Pages.

- **Recipes**: import from a link, screenshots or pasted text, or type one in. Gluten ingredients are flagged, with swaps suggested.
- **Groceries**: add a recipe or a planned week, and its ingredients are combined and sorted by aisle.
- **Today**: daily calories, protein, carbs, fat and net carbs, plus an 18:6 fasting timer (adjustable).
- **Log food**: search packaged foods (free), look up restaurant items, describe a meal, log a recipe, or paste a meal code from Claude (or open a `#log=` link).

Free mode needs no keys:
- Links: reads the recipe data that most recipe sites publish (through a public page-fetching service).
- Screenshots: on-device text recognition (Tesseract.js, bundled in `ocr/`), so nothing is uploaded.
- Macros: USDA FoodData Central. It uses a shared demo key, or you can add your own free key in Settings.

An Anthropic API key in Settings is optional. It upgrades these imports and adds restaurant lookups.

Your data is stored on your phone only (export a backup from Settings). The optional Anthropic API key is also stored only on your phone. It's never in this repo.
