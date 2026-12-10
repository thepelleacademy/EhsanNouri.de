"""Germany-only filter and Bundesland lookup (Ehsan wants positions in Germany only, in all states)."""
from __future__ import annotations

import re

GERMANY = {"deutschland", "germany", "de", "deu"}

# Places outside Germany that show up in German-language job boards (lowercase, matched as words).
FOREIGN = [
    "österreich", "austria", "wien", "vienna", "graz", "linz", "salzburg", "innsbruck", "klagenfurt",
    "schweiz", "switzerland", "suisse", "zürich", "zurich", "basel", "bern", "genf", "geneva", "lausanne", "luzern",
    "zug", "st. gallen", "winterthur", "liechtenstein", "vaduz", "luxembourg", "luxemburg",
    "netherlands", "niederlande", "amsterdam", "rotterdam", "eindhoven", "den haag", "utrecht", "belgium", "belgien",
    "brussels", "brüssel", "france", "frankreich", "paris", "poland", "polen", "warsaw", "czech", "tschechien",
    "prague", "prag", "denmark", "dänemark", "copenhagen", "sweden", "schweden", "stockholm", "italy", "italien",
    "spain", "spanien", "portugal", "united kingdom", "uk", "england", "london", "ireland", "dublin", "usa",
    "united states", "canada", "india", "china", "hungary", "ungarn", "budapest", "romania", "rumänien",
]
_FOREIGN_RE = re.compile(r"(?<![\w])(" + "|".join(re.escape(w) for w in FOREIGN) + r")(?![\w])")

# Bigger cities → Bundesland (only used when a source gives no state).
CITY_STATE = {
    "Baden-Württemberg": ["stuttgart", "karlsruhe", "mannheim", "freiburg", "heidelberg", "ulm", "heilbronn",
                          "pforzheim", "reutlingen", "esslingen", "ludwigsburg", "tübingen", "konstanz",
                          "friedrichshafen", "aalen", "sindelfingen", "böblingen"],
    "Bayern": ["münchen", "munich", "nürnberg", "nuremberg", "augsburg", "regensburg", "ingolstadt", "würzburg",
               "fürth", "erlangen", "bamberg", "bayreuth", "landshut", "passau", "deggendorf", "straubing",
               "rosenheim", "kempten", "aschaffenburg", "schweinfurt", "amberg", "garching", "dingolfing", "freising"],
    "Berlin": ["berlin"],
    "Brandenburg": ["potsdam", "cottbus", "frankfurt (oder)"],
    "Bremen": ["bremen", "bremerhaven"],
    "Hamburg": ["hamburg"],
    "Hessen": ["frankfurt", "wiesbaden", "darmstadt", "kassel", "offenbach", "gießen", "marburg", "fulda", "hanau"],
    "Mecklenburg-Vorpommern": ["rostock", "schwerin", "greifswald", "neubrandenburg", "wismar"],
    "Niedersachsen": ["hannover", "braunschweig", "osnabrück", "oldenburg", "göttingen", "wolfsburg",
                      "hildesheim", "salzgitter", "lüneburg", "celle"],
    "Nordrhein-Westfalen": ["köln", "cologne", "düsseldorf", "dortmund", "essen", "duisburg", "bochum", "wuppertal",
                            "bielefeld", "bonn", "münster", "aachen", "gelsenkirchen", "mönchengladbach", "krefeld",
                            "paderborn", "siegen", "leverkusen", "oberhausen", "hagen", "neuss", "gütersloh"],
    "Rheinland-Pfalz": ["mainz", "ludwigshafen", "koblenz", "trier", "kaiserslautern", "worms"],
    "Saarland": ["saarbrücken", "saarlouis", "homburg"],
    "Sachsen": ["dresden", "leipzig", "chemnitz", "zwickau", "freiberg", "görlitz"],
    "Sachsen-Anhalt": ["magdeburg", "halle", "dessau"],
    "Schleswig-Holstein": ["kiel", "lübeck", "flensburg", "neumünster"],
    "Thüringen": ["erfurt", "jena", "gera", "weimar", "ilmenau", "gotha"],
}
STATES = list(CITY_STATE)


def is_foreign(location: str, country: str = "") -> bool:
    c = (country or "").strip().lower()
    if c:
        return c not in GERMANY      # the source states the country: trust it
    loc = (location or "").lower()
    if any(s.lower() in loc for s in STATES) or "germany" in loc or "deutschland" in loc:
        return False
    return bool(_FOREIGN_RE.search(loc))


def guess_state(location: str) -> str:
    loc = (location or "").lower()
    for state in STATES:
        if state.lower() in loc:
            return state
    for state, cities in CITY_STATE.items():
        if any(re.search(r"(?<![\w])" + re.escape(c) + r"(?![\w])", loc) for c in cities):
            return state
    return ""
