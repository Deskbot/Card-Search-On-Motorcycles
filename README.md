# Card Search On Motorcycles

Fast Yu-Gi-Oh card name search.

## What it does

* Builds a search index for card names, which allows for fuzzy matching.
* Returns ranked list of card matches for interactive or programmatic search

## Install

```sh
npm i card-search-on-motorcycles
```

or

```sh
deno add jsr:card-search-on-motorcycles
```

## Basic usage

```ts
import { getMatches } from "card-search-on-motorcycles"

const matches = await getMatches("dark magician")
console.log(matches.map(card => card.name))
```

## Development

Install Deno.

### Run tests

From the repository root:

```sh
deno test --parallel
```

### CLI Tool

Use this for playing around with the search.

```sh
./scripts/cli.sh
```

### Publish

```sh
deno publish
```

```sh
deno run publish-npm
```
