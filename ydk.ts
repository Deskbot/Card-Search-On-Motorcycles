export type CardQty = {
    id: number
    qty: number
}

export type Deck = {
    main: CardQty[]
    extra: CardQty[]
    side: CardQty[]
}

export function buildYdk(deck: Deck): string {
    let output = "#main\n"
    for (const { id, qty } of deck.main) {
        for (let i = 0; i < qty; i++) {
            output += id + "\n"
        }
    }
    output += "#extra\n"
    for (const { id, qty } of deck.extra) {
        for (let i = 0; i < qty; i++) {
            output += id + "\n"
        }
    }
    output += "!side\n"
    for (const { id, qty } of deck.side) {
        for (let i = 0; i < qty; i++) {
            output += id + "\n"
        }
    }
    return output
}
