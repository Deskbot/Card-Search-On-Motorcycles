# Card Search On Motorcycles

Fast fuzzy card-name search, originally built for Yu-Gi-Oh.

## What it does

- Builds an index of card names for fuzzy searching, on the backend.
- Runs browser-safe searches against the prebuilt index.
- Offers helpers for fetching card data and serializing indexes.

## Install

```sh
npm i card-search-on-motorcycles
```

or (coming soon)

```sh
deno add jsr:@thomas-richards/card-search-on-motorcycles
```

## Building an index

Building an index is backend only, as it loads an English word list to understand compound card names (e.g. "Doomcaliber").

```ts
import { buildCardIndex } from "card-search-on-motorcycles/indexer"
import { newSearchable, serializeIndex } from "card-search-on-motorcycles"

// Create indexable cards. This just contains card indexes and names.
const cards = [
  newSearchable(1, "Dark Magician"),
  newSearchable(2, "Blue-Eyes White Dragon"),
]

const index = buildCardIndex(cards)

// Serve this JSON to browsers.
const indexFile = JSON.stringify(serializeIndex(index))
```

## Browser-safe search

```ts
import { deserializeIndex, findMatches } from "card-search-on-motorcycles"

const index = deserializeIndex(await (await fetch("/index.json")).json())
const results = findMatches("drk magicia", index)

// If you want more data about the card, you will have to store it elsewhere and use the id to retrieve it.
console.log(results[0].id, results[0].name)
```

## Backend caching

Caching is opt-in and intended for backend use.

```ts
import { defaultFetchIndexSources, loadCardIndex } from "card-search-on-motorcycles/cache"

const index = await loadCardIndex({
  fetchIndexSources: defaultFetchIndexSources,
  additionalWordsCacheFile: "./cache/additional-words.json",
  cardDataCacheFile: "./cache/cards.json",
  indexCacheFile: "./cache/index.json",
  indexGzipCacheFile: "./cache/index.json.gz",
})
```

Use `cardDataCacheFile` to cache fetched card data, `additionalWordsCacheFile` to cache the words, beyond the English dictionary, used to build the index, `indexCacheFile` to cache the serialized search index, and `indexGzipCacheFile` when you also want a gzipped index file for serving to browsers.

## YgoPro data

Use the YgoPro entry point when you want to fetch card data yourself. It returns the full card records from YgoPro, plus the endpoint's `Last-Modified` date when one is available.

```ts
import { fetchYgoProCards } from "card-search-on-motorcycles/ygopro"

const { cards, lastModified } = await fetchYgoProCards()

for (const card of cards) {
  console.log(card.name, card.atk, card.def)
}
```

You can pass YgoPro query options through `fetchYgoProCards` when you only need part of the database.

```ts
const { cards } = await fetchYgoProCards({
  fname: "magician",
  type: "Effect Monster",
  sort: "name",
})
```

## Entry points

- `card-search-on-motorcycles` exports browser-safe search and index serialization APIs.
- `card-search-on-motorcycles/indexer` exports backend-only index building.
- `card-search-on-motorcycles/cache` exports Deno file-cache helpers.
- `card-search-on-motorcycles/ygopro` exports YgoPro fetching and mapping helpers.

## Development

Install Deno.

### Run tests

This skips the performance tests, to keep it quick.

```sh
deno task test
```

### Run performance tests

```sh
deno task perf
```

### CLI Tool

Use this for playing around with the search.

```sh
./scripts/cli.sh
```

### Publish

JSR
```sh
deno publish
```

NPM
```sh
deno run publish-npm
```
