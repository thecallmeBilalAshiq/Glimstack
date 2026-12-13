# Custom fingerprints

Glimstack's own fingerprints. They are merged with `../upstream/` when the engine loads its database.

**File:** `technologies.json`, in the same format as an upstream `technologies/*.json` file:

```json
{
  "Example CMS": {
    "cats": [1],
    "website": "https://example.com",
    "icon": "Example CMS.svg",
    "headers": { "X-Powered-By": "ExampleCMS(?:/([\\d.]+))?\;version:\\1" },
    "meta": { "generator": "^Example CMS" },
    "implies": ["PHP"]
  }
}
```

**Rules**
- A custom entry **replaces** the upstream entry with the same slug (the name lowercased, with every run of characters other than `a-z0-9` turned into `-`). Fields are not merged, so copy the upstream entry first if you only want to change one pattern.
- Field reference: the upstream [schema.json](https://github.com/enthec/webappanalyzer/blob/main/schema.json) and PLAN.md §3.
- `cats` are category IDs from `../upstream/categories.json`.
- Put a custom icon in `icons/` next to this file (keep it under 16 KB, D-022).
- Every custom entry needs a test or a fixture that proves it detects something (or, for an override that removes a false positive, that it no longer does: see `resolve.test.ts`).
- Good entries should also go upstream as a pull request to enthec/webappanalyzer.
