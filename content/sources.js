// Edit this list to change what gets promoted and in what order.
// Lower tier = higher on the page. Within a tier, the engine's own order is kept.
// "example.org" matches example.org and any subdomain (en.example.org).
// ".gov" (leading dot) matches any host ending in .gov.
const TRUSTED_SOURCES = [
  { tier: 1, domains: ["wikipedia.org"] },
  {
    tier: 2, // reference works
    domains: [
      "britannica.com", "wiktionary.org", "wikimedia.org", "wikidata.org",
      "plato.stanford.edu", "iep.utm.edu", "scholarpedia.org",
      "merriam-webster.com", "oed.com", "treccani.it", "worldhistory.org",
      "developer.mozilla.org", "docs.python.org",
    ],
  },
  {
    tier: 3, // official, academic, scientific
    domains: [
      ".gov", ".gov.uk", ".gouv.fr", ".gov.it", ".edu", ".ac.uk", ".ac.be",
      "europa.eu", "who.int", "un.org", "oecd.org", "worldbank.org",
      "nature.com", "science.org", "arxiv.org", "pubmed.ncbi.nlm.nih.gov",
      "ugent.be", "vub.be", "kuleuven.be",
    ],
  },
  {
    tier: 4, // wire services and public broadcasters
    domains: ["reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "vrt.be"],
  },
];
