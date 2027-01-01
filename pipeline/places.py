"""Compare job places that every source writes in its own way.

"Stockholm, SE", "Stockholm, STHLM, SE", "Stockholm HQ" and "Stockholm" are one city.
Keep in step with src/lib/samePlace.ts: both are tested with tests/fixtures/same_place.json.
"""

from __future__ import annotations

import re
import unicodedata

_LETTERS = str.maketrans({"ø": "o", "æ": "ae", "ß": "ss"})

# Parts of a location that say nothing about the city.
_NOT_A_CITY = frozenset(
    (
        "se dk no fi uk gb de us eu "
        "sweden sverige denmark danmark norway norge finland suomi germany deutschland france spain italy poland "
        "portugal netherlands nederland belgium switzerland austria ireland england scotland greece hungary romania "
        "croatia serbia israel india "
        "europe emea nordics nordic scandinavia worldwide global anywhere "
        "remote hybrid onsite distributed flexible"
    ).split()
) | {
    "united kingdom", "united states", "saudi arabia", "hela sverige", "on site", "remote job", "remote ireland",
    "location negotiable", "multiple locations", "anywhere in france",
}

_SAME_CITY = {
    "gothenburg": "goteborg",
    "kobenhavn": "copenhagen",
    "helsingfors": "helsinki",
    "esbo": "espoo",
    "munchen": "munich",
}


def places_in(text: str | None) -> list[str]:
    """The places a location names, main city first: "Sweden - Lund" -> ["lund"], "Remote" -> []."""
    lowered = unicodedata.normalize("NFKD", str(text or "").lower().translate(_LETTERS))
    folded = "".join(char for char in lowered if not unicodedata.combining(char))
    places: list[str] = []
    for part in re.split(r"[,;:/|()]|\s[-–]\s", folded):
        words = re.sub(r"[^a-z0-9]+", " ", part).strip()
        place = re.sub(r" (hq|office|headquarters)$", "", words)
        if not place or place[0].isdigit() or place in _NOT_A_CITY:
            continue
        place = _SAME_CITY.get(place, place)
        if place not in places:
            places.append(place)
    return places


def same_place(left: str | None, right: str | None) -> bool:
    """True when one side's main city is named by the other, or when a side names no city at all."""
    left_places, right_places = places_in(left), places_in(right)
    if not left_places or not right_places:
        return True
    return left_places[0] in right_places or right_places[0] in left_places
