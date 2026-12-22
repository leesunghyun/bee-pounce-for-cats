# Bee Pounce for Cats

A game for cats: a fluffy bee walks, stops, peeks and flies on a white screen. Open it on a phone or tablet, put it on the floor, and stay with your cat.

Play: https://leesunghyun.github.io/bee-pounce-for-cats/

## Sound (trial)

Visits take turns with and without small bee sounds: a soft buzz or rustle when the cat has not touched the screen for a while, and short wing sounds. They start after the first touch. Open the page with `#sound=on` or `#sound=off` to choose for one visit.

## Play log

To make the game more fun for cats, this web page sends a play log without names or contact details to a Google Firebase database (Tokyo region) that only the developer can read.

- **Sent:** a random number kept in this browser and a visit count (used to count players and return visits), a random number for each play, part number and time, game version, screen size, how long the game was open, when and where the screen was tapped, what the bee was doing, catches, and whether sound was on and when it played. The first part of each play also includes what the game had learned in this browser, with short summaries of up to 200 earlier plays.
- **When:** when the page opens or is reopened after a long break, while the cat is playing, and for about four minutes after its last touch. Parts that could not be sent wait in this browser and are sent on a later visit.
- **Kept:** for up to 12 months, then deleted.
- **Not sent:** your name, email address, location, contacts, photos, or device identifiers. The developer does not store IP addresses, although Google receives them as with any web request.
- **Stop:** open https://leesunghyun.github.io/bee-pounce-for-cats/#log=off once in the browser you play in. Use `#log=on` to allow it again. Browsers that send Global Privacy Control are not logged. Clearing this site's data erases what is stored in the browser and starts over with a new number; it does not delete what was already sent.

The YouTube Playables version sends none of this.
