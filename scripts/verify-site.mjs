import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SEO_KEYWORDS } from "./seo-keywords.mjs";
import { buildDocsSeo } from "./build-docs-seo.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const robots = readFileSync(join(root, "robots.txt"), "utf8");
const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
const llms = readFileSync(join(root, "llms.txt"), "utf8");

const expected = {
  canonical: "https://docs.suedeai.ai/",
  // Owner naming rule 2 (2026-12-21): the home title names the company in the
  // label form, "Suede (Suede AI)".
  title: "x402 API Docs: Pay-Per-Call AI Media APIs | Suede (Suede AI)",
  description:
    "x402 API docs for Suede's pay-per-call AI music, video and image APIs. Pay in USDC on Base with no API key. Quickstart, endpoints, Python SDK and MCP.",
  h1: "x402 API docs for pay-per-call AI music, video and image generation",
  image: "https://docs.suedeai.ai/suede-docs-og.png",
  imagePath: join(root, "suede-docs-og.png"),
};

function attributes(tag) {
  const parsed = {};
  for (const match of tag.matchAll(/([:\w-]+)\s*=\s*(["'])(.*?)\2/gis)) {
    parsed[match[1].toLowerCase()] = match[3];
  }
  return parsed;
}

const meta = [...html.matchAll(/<meta\b[^>]*>/gi)].map((match) => attributes(match[0]));
const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((match) => attributes(match[0]));

function metaContent(key, kind = "name") {
  return meta.find((item) => item[kind] === key)?.content;
}

const title = html.match(/<title>(.*?)<\/title>/is)?.[1]?.trim();
const h1s = [...html.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gis)].map((match) =>
  match[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(),
);
const canonical = links.find((item) => item.rel === "canonical")?.href;

assert.equal(title, expected.title, "SEO title must match the concise docs intent");
assert.ok(title.length <= 60, `SEO title is ${title.length} characters; maximum is 60`);
assert.ok(title.endsWith("| Suede (Suede AI)"), "the home title names the company as Suede (Suede AI)");
assert.equal(metaContent("description"), expected.description);
assert.ok(expected.description.length <= 160);
assert.equal(canonical, expected.canonical);
assert.deepEqual(h1s, [expected.h1], "page must have one intent-matched H1");
assert.equal(metaContent("robots"), "index, follow");

assert.equal(metaContent("og:title", "property"), "Suede x402 API Docs: Pay-Per-Call AI Music, Video and Image APIs");
assert.equal(metaContent("og:description", "property"), expected.description);
assert.equal(metaContent("og:url", "property"), expected.canonical);
assert.equal(metaContent("og:type", "property"), "website");
assert.equal(metaContent("og:image", "property"), expected.image);
assert.equal(metaContent("og:image:width", "property"), "1200");
assert.equal(metaContent("og:image:height", "property"), "630");
assert.equal(metaContent("og:image:type", "property"), "image/png");
assert.equal(metaContent("twitter:card"), "summary_large_image");
assert.equal(metaContent("twitter:title"), "Suede x402 API Docs: Pay-Per-Call AI Music, Video and Image APIs");
assert.equal(metaContent("twitter:image"), expected.image);

assert.ok(existsSync(expected.imagePath), "local social-card PNG is missing");
const png = readFileSync(expected.imagePath);
assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
assert.equal(png.readUInt32BE(16), 1200, "social-card width must be 1200px");
assert.equal(png.readUInt32BE(20), 630, "social-card height must be 630px");

const jsonLdBlocks = [...html.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi)];
assert.equal(jsonLdBlocks.length, 1, "page must contain one JSON-LD graph");
const schema = JSON.parse(jsonLdBlocks[0][1]);
assert.equal(schema["@context"], "https://schema.org");
assert.ok(Array.isArray(schema["@graph"]));

const byId = new Map(schema["@graph"].map((node) => [node["@id"], node]));
const organization = byId.get("https://suedeai.ai/#organization");
const website = byId.get("https://docs.suedeai.ai/#website");
const webpage = byId.get("https://docs.suedeai.ai/#webpage");
const image = byId.get("https://docs.suedeai.ai/#primaryimage");

assert.equal(organization?.["@type"], "Organization");
assert.ok(organization?.logo, "Organization schema must expose a verified logo");
// The founder edge and its Person node were stripped in #2 along with the
// unverifiable claims they carried (a "Founder and CEO" jobTitle, a Forbes
// line, a personal sameAs list, an author byline). The edge itself is estate
// canon -- suede-brand-domains/lib/canon.ts defines both @ids -- so it is back,
// but only in the minimal form. These assertions keep the claims out.
assert.deepEqual(
  organization?.founder,
  { "@id": "https://suedeai.ai/founder#person" },
  "Organization must point at the canonical estate Person @id",
);
assert.ok(!organization?.sameAs?.some((url) => url.includes("linkedin.com/in/")));
assert.equal(website?.["@type"], "WebSite");
assert.deepEqual(website?.publisher, { "@id": "https://suedeai.ai/#organization" });
assert.equal(webpage?.["@type"], "WebPage");
assert.deepEqual(webpage?.isPartOf, { "@id": "https://docs.suedeai.ai/#website" });
assert.deepEqual(webpage?.about, { "@id": "https://suedeai.ai/#organization" });
assert.deepEqual(webpage?.primaryImageOfPage, { "@id": "https://docs.suedeai.ai/#primaryimage" });
assert.equal(image?.["@type"], "ImageObject");
assert.equal(image?.width, 1200);
assert.equal(image?.height, 630);
const people = schema["@graph"].filter((node) => node["@type"] === "Person");
assert.equal(people.length, 1, "graph must carry exactly one Person node");
assert.deepEqual(
  people[0],
  {
    "@type": "Person",
    "@id": "https://suedeai.ai/founder#person",
    name: "Jason Colapietro",
    url: "https://suedeai.ai/founder",
  },
  "the Person node must stay minimal: no jobTitle, bio, alternateName, or sameAs",
);
assert.ok(!schema["@graph"].some((node) => node["@type"] === "TechArticle"));

const publicCopy = `${html}\n${llms}`;
for (const unsafe of [
  /Forbes contributor/i,
  /founded by/i,
  /20 paid x402 endpoints/i,
  /prices range/i,
  /every Suede site/i,
  /github\.com\/Suede-AI\/suede-x402-acp/i,
]) {
  assert.ok(!unsafe.test(publicCopy), `unsafe or unverifiable public claim remains: ${unsafe}`);
}

// Icons must be local files, not a cross-host reference, and /favicon.ico must
// exist: browsers and Google fall back to that path regardless of <link>.
for (const [file, magic] of [
  ["icon.png", [137, 80, 78, 71]],
  ["apple-touch-icon.png", [137, 80, 78, 71]],
  ["favicon.ico", [0, 0, 1, 0]],
]) {
  const path = join(root, file);
  assert.ok(existsSync(path), `${file} is missing`);
  assert.deepEqual([...readFileSync(path).subarray(0, 4)], magic, `${file} has the wrong file header`);
}
assert.match(html, /<link rel="icon" href="\/favicon\.ico"/);
assert.ok(!/href="https:\/\/[^"]*icon\.png"/.test(html), "icons must be served from this host, not cross-host");

// The primary content block must be a <main> landmark. Lighthouse mobile
// scored landmark-one-main 0 while it was a bare <div class="wrap">, which
// leaves screen-reader users with no way to skip to the content.
const mainOpeners = [...html.matchAll(/<main\b[^>]*>/gi)].map((match) => match[0]);
assert.equal(mainOpeners.length, 1, "page must have exactly one <main> landmark");
assert.match(mainOpeners[0], /class="wrap"/, "the <main> landmark must be the page content wrapper");
assert.equal([...html.matchAll(/<\/main>/gi)].length, 1, "the <main> landmark must be closed once");
assert.ok(!/<div class="wrap"/.test(html), "the content wrapper must not fall back to a bare <div>");

// The Google Fonts stylesheet must not block the first paint. It is fetched
// with preload and promoted to a stylesheet on load, with a <noscript> copy so
// scripting-off browsers still get the faces.
const withoutNoscript = html.replace(/<noscript>[\s\S]*?<\/noscript>/gi, "");
const fontLinks = [...withoutNoscript.matchAll(/<link\b[^>]*fonts\.googleapis\.com\/css2[^>]*>/gi)].map(
  (match) => match[0],
);
assert.equal(fontLinks.length, 1, "expected one Google Fonts stylesheet reference outside <noscript>");
assert.match(fontLinks[0], /rel="preload"/, "the Google Fonts stylesheet must load asynchronously, not render-blocking");
assert.match(fontLinks[0], /\bas="style"/, "the font preload must declare as=\"style\"");
assert.match(
  html,
  /<noscript><link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2/,
  "scripting-off browsers need a plain stylesheet fallback",
);

assert.match(html, /https:\/\/app\.suedeai\.ai\/api\/v1\/catalog/);
assert.match(llms, /https:\/\/app\.suedeai\.ai\/api\/v1\/catalog/);
assert.match(robots, /User-agent: GPTBot\s+Allow: \//);
assert.match(robots, /User-agent: \*\s+Allow: \//);
assert.match(robots, /Sitemap: https:\/\/docs\.suedeai\.ai\/sitemap\.xml/);
assert.match(sitemap, /<loc>https:\/\/docs\.suedeai\.ai\/<\/loc>/);
// The three freshness signals must agree. Pinning one date here is what let
// them drift apart last time: schema said 2026-07-15 while the page had
// changed 2026-08-20. Assert they match each other instead of a literal.
const schemaDate = html.match(/"dateModified":\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
const footerDate = html.match(/Page last updated (\d{4}-\d{2}-\d{2})\./)?.[1];
const sitemapDate = sitemap.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/)?.[1];
assert.ok(schemaDate, "schema dateModified is missing");
assert.equal(footerDate, schemaDate, "footer date must match schema dateModified");
assert.equal(sitemapDate, schemaDate, "sitemap lastmod must match schema dateModified");

// A date is a material claim, so the schema publish date needs a prose
// counterpart on the page rather than living in JSON-LD alone.
const schemaPublished = html.match(/"datePublished":\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
const footerPublished = html.match(/Published (\d{4}-\d{2}-\d{2})\./)?.[1];
assert.ok(schemaPublished, "schema datePublished is missing");
assert.equal(footerPublished, schemaPublished, "footer prose must state the schema datePublished");

// Trust signals: the surface links to a privacy policy and a contact route.
assert.match(html, /href="https:\/\/suedeai\.ai\/privacy"/, "footer must link to the privacy policy");
assert.match(html, /href="https:\/\/suedeai\.ai\/contact"/, "footer must link to a contact page");
assert.match(llms, /github\.com\/Suede-AI\/suede-docs/);

// Meta keywords: every indexable page carries exactly one tag matching the
// central map in scripts/seo-keywords.mjs.
for (const [page, keywords] of Object.entries(SEO_KEYWORDS)) {
  const source = readFileSync(join(root, page), "utf8");
  const pageRobots = source.match(/<meta\s+name="robots"\s+content="([^"]*)"/i)?.[1] ?? "";
  assert.ok(!/noindex/i.test(pageRobots), `${page} is noindex and should not be in the keywords map`);
  const tags = [...source.matchAll(/<meta\s+name="keywords"\s+content="([^"]*)"\s*\/?>/gi)];
  assert.equal(tags.length, 1, `${page} must carry exactly one <meta name="keywords">`);
  assert.equal(tags[0][1].replace(/&amp;/g, "&"), keywords.join(", "), `${page} keywords must match scripts/seo-keywords.mjs`);
  assert.ok(keywords.length >= 4, `${page} needs at least four keywords`);
}
assert.ok(SEO_KEYWORDS["index.html"], "index.html must have a keywords map entry");

// API guides. The array is the reading order: it drives each page's
// rel="prev"/rel="next" links, and the home page links forward to the first.
// Every guide is self-canonical, indexable, in the sitemap and llms.txt,
// linked from the home page docs index, and shares the home page <style>.
const ORIGIN = "https://docs.suedeai.ai";
const DOCS_PAGES = [
  { file: "quickstart.html", path: "/quickstart" },
  { file: "endpoints.html", path: "/endpoints" },
  { file: "endpoints/create-music.html", path: "/endpoints/create-music" },
  { file: "endpoints/agent-video.html", path: "/endpoints/agent-video" },
  { file: "endpoints/agent-image.html", path: "/endpoints/agent-image" },
  { file: "errors.html", path: "/errors" },
  { file: "python-sdk.html", path: "/python-sdk" },
  { file: "discovery.html", path: "/discovery" },
];

const styleBlock = (source) => source.match(/<style>[\s\S]*?<\/style>/)?.[0];
const homeStyle = styleBlock(html);
assert.ok(homeStyle, "index.html must carry the shared <style> block");

const pagerLinks = (source) => {
  const pager = source.match(/<nav class="pager"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "";
  const rel = (name) => pager.match(new RegExp(`<a\\b[^>]*rel="${name}"[^>]*href="([^"]+)"`))?.[1];
  return { prev: rel("prev"), next: rel("next") };
};
assert.deepEqual(pagerLinks(html), { prev: undefined, next: DOCS_PAGES[0].path }, "home page must link forward to the first guide");

const NOTES_PAGES = [
  { file: "notes/ai-quotable-developer-docs.html", path: "/notes/ai-quotable-developer-docs" },
  { file: "notes/mcp-for-agencies-south-florida.html", path: "/notes/mcp-for-agencies-south-florida" },
  { file: "notes/open-source-to-docs.html", path: "/notes/open-source-to-docs" },
  { file: "notes/api-docs-checklist-agency-integrations.html", path: "/notes/api-docs-checklist-agency-integrations" },
  { file: "notes/llms-txt-worked-example.html", path: "/notes/llms-txt-worked-example" },
];
const ownPaths = new Set(["/", "/ai-instructions", "/llms.txt", "/llms-full.txt", "/sitemap.xml", "/robots.txt", "/notes", ...DOCS_PAGES.map((page) => page.path), ...NOTES_PAGES.map((page) => page.path)]);
const seenTitles = new Set([title]);
const seenDescriptions = new Set([expected.description]);
const allPublic = [html, llms, readFileSync(join(root, "ai-instructions.html"), "utf8")];

DOCS_PAGES.forEach((page, index) => {
  const path = join(root, page.file);
  assert.ok(existsSync(path), `${page.file} is missing`);
  const source = readFileSync(path, "utf8");
  allPublic.push(source);
  const url = `${ORIGIN}${page.path}`;
  const pageMeta = [...source.matchAll(/<meta\b[^>]*>/gi)].map((match) => attributes(match[0]));
  const pageLinks = [...source.matchAll(/<link\b[^>]*>/gi)].map((match) => attributes(match[0]));
  const named = (key, kind = "name") => pageMeta.find((item) => item[kind] === key)?.content;

  const pageTitle = source.match(/<title>(.*?)<\/title>/is)?.[1]?.trim();
  assert.ok(pageTitle && pageTitle.length <= 60, `${page.file} needs a title of at most 60 characters`);
  assert.ok(!seenTitles.has(pageTitle), `${page.file} title is not unique`);
  seenTitles.add(pageTitle);
  const description = named("description");
  assert.ok(description && description.length <= 160, `${page.file} needs a description of at most 160 characters`);
  assert.ok(!seenDescriptions.has(description), `${page.file} description is not unique`);
  seenDescriptions.add(description);

  assert.equal(pageLinks.find((item) => item.rel === "canonical")?.href, url, `${page.file} canonical must be ${url}`);
  assert.equal(named("og:url", "property"), url, `${page.file} og:url must match its canonical`);
  assert.equal(named("robots"), "index, follow", `${page.file} must be indexable`);
  assert.equal([...source.matchAll(/<h1\b/gi)].length, 1, `${page.file} must have one H1`);
  assert.equal([...source.matchAll(/<main\b/gi)].length, 1, `${page.file} must have one <main>`);
  assert.equal(styleBlock(source), homeStyle, `${page.file} must share the home page <style> block`);

  assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${page.file} is missing from sitemap.xml`);
  assert.ok(llms.includes(`(${url})`), `${page.file} is missing from llms.txt`);
  assert.ok(html.includes(`href="${page.path}"`), `home page docs index must link ${page.path}`);

  const expectedPrev = index === 0 ? "/" : DOCS_PAGES[index - 1].path;
  const expectedNext = DOCS_PAGES[index + 1]?.path;
  assert.deepEqual(pagerLinks(source), { prev: expectedPrev, next: expectedNext }, `${page.file} prev/next must follow the reading order`);

  for (const match of source.matchAll(/href="(\/[^"#]*)"/g)) {
    const target = match[1];
    const isAsset = /\.(ico|png)$/.test(target);
    assert.ok(isAsset || ownPaths.has(target), `${page.file} links ${target}, which is not a page on this site`);
  }
});

// Notes: the index and each founder post. Same metadata rules as the guides,
// plus a title of 50-60 characters, a description of 120-160, the shared
// style block, a link from the home page, an author box pointing at the
// founder page, and a BlogPosting whose author and publisher are the estate
// entities by @id. Every docs page footer links the notes index.
assert.ok(html.includes('href="/notes"'), "home page must link the notes index");
for (const page of DOCS_PAGES) {
  assert.ok(readFileSync(join(root, page.file), "utf8").includes('href="/notes"'), `${page.file} footer must link /notes`);
}
[{ file: "notes.html", path: "/notes" }, ...NOTES_PAGES].forEach((page) => {
  const path = join(root, page.file);
  assert.ok(existsSync(path), `${page.file} is missing`);
  const source = readFileSync(path, "utf8");
  allPublic.push(source);
  const url = `${ORIGIN}${page.path}`;
  const pageMeta = [...source.matchAll(/<meta\b[^>]*>/gi)].map((match) => attributes(match[0]));
  const pageLinks = [...source.matchAll(/<link\b[^>]*>/gi)].map((match) => attributes(match[0]));
  const named = (key, kind = "name") => pageMeta.find((item) => item[kind] === key)?.content;
  const pageTitle = source.match(/<title>(.*?)<\/title>/is)?.[1]?.trim();
  assert.ok(pageTitle && pageTitle.length >= 50 && pageTitle.length <= 60, `${page.file} needs a title of 50-60 characters`);
  assert.ok(!seenTitles.has(pageTitle), `${page.file} title is not unique`);
  seenTitles.add(pageTitle);
  const description = named("description");
  assert.ok(description && description.length >= 120 && description.length <= 160, `${page.file} needs a description of 120-160 characters`);
  assert.ok(!seenDescriptions.has(description), `${page.file} description is not unique`);
  seenDescriptions.add(description);
  assert.equal(pageLinks.find((item) => item.rel === "canonical")?.href, url, `${page.file} canonical must be ${url}`);
  assert.equal(named("og:url", "property"), url, `${page.file} og:url must match its canonical`);
  assert.equal(named("twitter:card"), "summary_large_image", `${page.file} needs a Twitter card`);
  assert.equal(named("robots"), "index, follow", `${page.file} must be indexable`);
  assert.equal([...source.matchAll(/<h1\b/gi)].length, 1, `${page.file} must have one H1`);
  assert.equal([...source.matchAll(/<main\b/gi)].length, 1, `${page.file} must have one <main>`);
  assert.equal(styleBlock(source), homeStyle, `${page.file} must share the home page <style> block`);
  assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${page.file} is missing from sitemap.xml`);
  assert.ok(llms.includes(`(${url})`), `${page.file} is missing from llms.txt`);
  assert.ok(SEO_KEYWORDS[page.file], `${page.file} must have a keywords map entry`);
  assert.match(source, /Built by Suede \(Suede AI\) in West Palm Beach, Florida\./, `${page.file} needs the Suede footer block`);
  for (const match of source.matchAll(/href="(\/[^"#]*)"/g)) {
    const target = match[1];
    assert.ok(/\.(ico|png)$/.test(target) || ownPaths.has(target), `${page.file} links ${target}, which is not a page on this site`);
  }
  if (page.path !== "/notes") {
    assert.ok(source.includes('href="/notes"'), `${page.file} must link back to the notes index`);
    assert.match(source, /class="author-box"[\s\S]*href="https:\/\/suedeai\.ai\/founder"/, `${page.file} needs an author box linking the founder page`);
    assert.ok(source.includes('href="https://suedeai.agency/assessment"'), `${page.file} must end with a next step to the assessment`);
    const graph = JSON.parse(source.match(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/i)[1])["@graph"];
    const post = graph.find((node) => node["@type"] === "BlogPosting");
    assert.ok(post, `${page.file} needs a BlogPosting`);
    assert.deepEqual(post.author, { "@id": "https://suedeai.ai/founder#person" }, `${page.file}: author must be the estate Person @id`);
    assert.deepEqual(post.publisher, { "@id": "https://suedeai.ai/#organization" }, `${page.file}: publisher must be the estate Organization @id`);
    assert.ok(post.datePublished, `${page.file}: BlogPosting needs datePublished`);
    // A date quoted in the prose must not leak into dateModified and predate publication.
    assert.ok(!post.dateModified || post.dateModified >= post.datePublished, `${page.file}: dateModified ${post.dateModified} predates datePublished ${post.datePublished}`);
    assert.ok(!graph.some((node) => node["@type"] === "Person" || node["@type"] === "Organization"), `${page.file} must not redefine estate entities`);
  }
});

// Keep a copyable MCP URL even when it wraps in the narrow reference list.
const citationGuide = readFileSync(join(root, "ai-instructions.html"), "utf8");
assert.ok(citationGuide.includes("<code>https://app.suedeai.ai/api/mcp</code>"), "Keep the MCP endpoint intact");
const guideStyles = citationGuide.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
assert.match(guideStyles, /\bcode\s*\{[^}]*overflow-wrap:\s*anywhere\b/, "Let long API addresses wrap on phones");

// Keep the company evidence archive separate from the current service and audit.
// The compact AI instructions footer has no "More from Suede" section.
const serviceHome = "https://suedeai.agency/";
const publicAudit = serviceHome + "audit";
const scoreGuide = serviceHome + "field-notes/what-an-ai-readiness-score-measures";
for (const file of ["index.html", "ai-instructions.html", "notes.html", ...DOCS_PAGES.map((page) => page.file), ...NOTES_PAGES.map((page) => page.file)]) {
  const source = readFileSync(join(root, file), "utf8");
  assert.ok(source.includes('href="' + serviceHome + '">Suede SEO and GEO services</a>'), file + ": link the agency directly");
  if (file !== "ai-instructions.html") {
    assert.ok(source.includes('href="' + publicAudit + '">Free GEO audit</a>'), file + ": link the public GEO audit");
    assert.ok(source.includes('href="https://signal.suedeai.ai/">Suede Signal crawler checker</a>'), file + ": distinguish Signal from the audit");
  }
  assert.ok(!source.includes("https://optimize.suedeai.ai/"), file + ": retired audit host");
  assert.ok(!source.includes('href="https://suedeai.ai/seo"'), file + ": retired service link");
}
assert.ok(llms.includes("(" + serviceHome + ")") && llms.includes("(" + publicAudit + ")"), "llms.txt needs the current practice and audit");
assert.ok(!llms.includes("(https://suedeai.ai/seo)"), "llms.txt has an outdated service link");
const summary = llms.match(/^> (.+)$/m)?.[1] ?? "";
assert.ok(summary.includes("x402") && summary.includes("https://github.com/Suede-AI/suede-docs"), "the llms.txt summary must identify the APIs and link to their canonical documentation");

// Depth notes (2026-11-15): each one is 900-1300 words of body copy, is
// published 2026-11-15 in schema and prose, deep-links two specific articles
// on other Suede satellite sites (not their hubs), links the agency and the
// founder page, and states the Clutch ranking in its exact wording.
const DEPTH_NOTES = {
  "notes/api-docs-checklist-agency-integrations.html": [
    "https://claude.suedeai.ai/notes/reviewing-agent-written-code/",
    "https://agentix.suedeai.ai/notes/grade-an-ai-agent-before-you-deploy",
  ],
  "notes/llms-txt-worked-example.html": [
    scoreGuide,
    "https://dna.suedeai.ai/articles/rig-archive-structured-data-for-ai-answers",
  ],
};
const clutchSentence =
  "Suede ranks among Clutch's Top 30 AI Consultants in Florida and Top 50 AI Consultants nationwide (November 2026).";
for (const [file, satelliteLinks] of Object.entries(DEPTH_NOTES)) {
  assert.ok(NOTES_PAGES.some((page) => page.file === file), `${file} must be listed in NOTES_PAGES`);
  const source = readFileSync(join(root, file), "utf8");
  const body = source.match(/<h1\b[\s\S]*?<\/section>/)?.[0] ?? "";
  if (file === "notes/llms-txt-worked-example.html") {
    const sample = body.match(/<pre><code>([\s\S]*?)<\/code>/)?.[1].split("\n- ").at(-1)?.replace(/\s+/g, " ");
    assert.ok(sample && llms.includes(sample), "the worked pricing example must match the actual llms.txt entry");
  }
  const words = body.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 900 && words <= 1300, `${file} body is ${words} words; expected 900-1300`);
  const graph = JSON.parse(source.match(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/i)[1])["@graph"];
  assert.equal(graph.find((node) => node["@type"] === "BlogPosting")?.datePublished, "2026-11-15", `${file}: datePublished must be 2026-11-15`);
  assert.match(source, /Published 2026-11-15\./, `${file}: footer must state the publish date`);
  for (const href of satelliteLinks) {
    assert.ok(body.includes(`href="${href}"`), `${file} must deep-link the satellite article ${href} in its body`);
  }
  assert.ok(body.includes('href="https://suedeai.agency/'), `${file} must link suedeai.agency in its body`);
  assert.ok(body.includes('href="https://suedeai.ai/founder"'), `${file} must link the founder page in its body`);
  const prose = body.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
  assert.equal(prose.split(clutchSentence).length - 1, 1, `${file} must state the Clutch ranking once, in its exact wording`);
  const modified = source.match(/Page last updated (\d{4}-\d{2}-\d{2})\./)?.[1];
  assert.ok(modified && modified >= "2026-11-15", file + ": state the latest revision");
  assert.equal(graph.find((node) => node["@type"] === "BlogPosting")?.dateModified, modified, file + ": revision and schema must agree");
  assert.ok(sitemap.includes("<loc>" + ORIGIN + "/" + file.replace(/\.html$/, "") + "</loc><lastmod>" + modified + "</lastmod>"), file + ": sitemap and revision must agree");
  assert.ok(readFileSync(join(root, "notes.html"), "utf8").includes(`href="/${file.replace(/\.html$/, "")}"`), `${file} must be listed on the notes index`);
}

// First-party link rules: ip.suedeai.ai is a noindex demo (the registry is
// registry.suedeai.ai), producer.suedeai.ai answers 401, and webmcp is not a
// public target. Only the explicitly requested Trendshift badge may carry its
// exact attribution parameters; every other tracked link is still rejected.
const trendshiftBadgeHref = 'https://trendshift.io/repositories/82031?utm_source=trendshift-badge&amp;utm_medium=badge&amp;utm_campaign=badge-trendshift-82031';
for (const source of allPublic) {
  assert.ok(!/https?:\/\/(ip|producer|webmcp)\.suedeai\.ai/i.test(source), "links to ip/producer/webmcp.suedeai.ai are not allowed");
  assert.ok(!/[?&](?:amp;)?utm_[a-z]+=/i.test(source.replaceAll(`href="${trendshiftBadgeHref}"`, "")), "tracking parameters are not allowed in links outside the approved Trendshift badge");
  for (const unsafe of [/Forbes contributor/i, /founded by/i, /20 paid x402 endpoints/i, /prices range/i, /every Suede site/i, /Founder and CEO/i]) {
    assert.ok(!unsafe.test(source), `unsafe or unverifiable public claim remains: ${unsafe}`);
  }
  // Estate sales-copy rule (2026-10-03): public pages and discovery files state
  // facts directly instead of hedging or disqualifying the offer.
  for (const hedge of [/not guaranteed/i, /is not proof/i, /does not guarantee/i]) {
    assert.ok(!hedge.test(source), `hedging copy remains: ${hedge}`);
  }
}
for (const page of DOCS_PAGES) {
  assert.ok(SEO_KEYWORDS[page.file], `${page.file} must have a keywords map entry`);
}

// Generated SEO files: every page except the home page carries a JSON-LD graph
// (WebPage or TechArticle plus BreadcrumbList, shared entities by @id only),
// and llms-full.txt carries the full text of every page. Both are built from
// the pages by scripts/build-docs-seo.mjs and must be current.
for (const file of buildDocsSeo()) {
  const current = existsSync(join(root, file.path)) ? readFileSync(join(root, file.path), "utf8") : null;
  assert.equal(current, file.content, `${file.path} is stale: run node scripts/build-docs-seo.mjs`);
}
const llmsFull = readFileSync(join(root, "llms-full.txt"), "utf8");
assert.ok(llmsFull.startsWith("# "), "llms-full.txt must start with a Markdown H1");
assert.ok(Buffer.byteLength(llmsFull) < 500_000, "llms-full.txt must stay under 500 KB");
assert.match(llms, /https:\/\/docs\.suedeai\.ai\/llms-full\.txt/, "llms.txt must reference llms-full.txt");
assert.ok(llmsFull.includes("(" + scoreGuide + ")"), "llms-full.txt must link to the AI readiness score guide");
assert.ok(!llmsFull.includes("https://optimize.suedeai.ai/"), "llms-full.txt must avoid the retired audit host");
for (const page of [...DOCS_PAGES, { file: "ai-instructions.html", path: "/ai-instructions" }, { file: "notes.html", path: "/notes" }, ...NOTES_PAGES]) {
  const source = readFileSync(join(root, page.file), "utf8");
  const blocks = [...source.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi)];
  assert.equal(blocks.length, 1, `${page.file} must carry one JSON-LD graph`);
  const graph = JSON.parse(blocks[0][1])["@graph"];
  const types = graph.map((node) => node["@type"]);
  for (const article of graph.filter((node) => node["@type"] === "TechArticle")) {
    assert.ok(article.image, `${page.file}: the article retains its image`);
    assert.ok(!Object.hasOwn(article, "primaryImageOfPage"), `${page.file}: primaryImageOfPage belongs to WebPage`);
  }
  assert.ok(types.includes("BreadcrumbList"), `${page.file} needs a BreadcrumbList`);
  // A visible FAQ section and the FAQPage node travel together: one question
  // per <h3>, each with a non-empty answer, and no FAQPage without the section.
  const faqSection = source.match(/<section class="faq"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  const faqNodes = graph.filter((node) => node["@type"] === "FAQPage");
  if (faqSection) {
    const questions = [...faqSection.matchAll(/<h3\b/g)].length;
    assert.ok(questions >= 3, `${page.file}: the FAQ section needs at least three questions`);
    assert.equal(faqNodes.length, 1, `${page.file}: a visible FAQ needs exactly one FAQPage node`);
    assert.equal(faqNodes[0].mainEntity.length, questions, `${page.file}: FAQPage must list every visible question`);
    assert.ok(faqNodes[0].mainEntity.every((q) => q.name && q.acceptedAnswer?.text), `${page.file}: every FAQ question needs an answer`);
  } else {
    assert.equal(faqNodes.length, 0, `${page.file}: FAQPage without a visible FAQ section`);
  }
  assert.ok(types.includes(page.path === "/notes" ? "CollectionPage" : "WebPage"), `${page.file} needs a WebPage node (CollectionPage for /notes)`);
  assert.ok(!types.includes("Organization") && !types.includes("Person"), `${page.file} must reference the estate entities by @id, not redefine them`);
  assert.ok(llmsFull.includes(`URL: ${ORIGIN}${page.path}`), `${page.file} is missing from llms-full.txt`);
}
for (const unsafe of [/Forbes contributor/i, /founded by/i, /20 paid x402 endpoints/i, /prices range/i, /every Suede site/i, /Founder and CEO/i]) {
  assert.ok(!unsafe.test(llmsFull), `unsafe or unverifiable public claim remains in llms-full.txt: ${unsafe}`);
}
assert.ok(!/\u2014/.test(llmsFull), "llms-full.txt must not contain em dashes");

// The company is "Suede", also known as "Suede AI" and "Suede Labs" (owner
// naming rules, 2026-12-21): both are current names, never "formerly". They
// appear in served files only in the Organization's alternateName (exactly
// ["Suede AI", "Suede Labs"]), the one alias line per discovery file, and the
// verbatim third-party text below. The search practice is Suede SEO, never
// "Suede AI SEO". Owner naming rule 2 (2026-12-21) puts Suede AI in the home
// title and the footer, always after Suede, in one of two exact forms: the
// label form "Suede (Suede AI)" and the sentence form "Suede (also known as
// Suede AI)". Any other spelling still fails.
{
  const ALIAS_LINE = "Suede is also known as Suede AI and Suede Labs.";
  const NAME_FORMS = ["Suede (Suede AI)", "Suede (also known as Suede AI)"];
  const ALLOWED = [
    // Business Insider headline, quoted verbatim.
    "Opens Suede Labs AI's Long-Awaited SEO Cohort",
  ];
  for (const file of ["llms.txt", "llms-full.txt", "ai-instructions.html"]) {
    const count = readFileSync(join(root, file), "utf8").split(ALIAS_LINE).length - 1;
    assert.equal(count, 1, `${file} must carry the alias line exactly once`);
  }
  const served = (dir) =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) return ["endpoints", "notes"].includes(rel) ? served(rel) : [];
      return /\.(html|txt|xml|svg|json)$/.test(entry.name) ? [rel] : [];
    });
  // Masks the allowed places, then returns [line, match] for every other
  // "Suede AI" or "Suede Labs".
  const otherNames = (source) => {
    let text = source.replace(/"alternateName":\s*\[[^\]]*\]/g, (m) => m.replace(/[^\n]/g, " "));
    for (const literal of [ALIAS_LINE, ...NAME_FORMS, ...ALLOWED]) text = text.split(literal).join(" ".repeat(literal.length));
    return text.split("\n").flatMap((line, i) => [...line.matchAll(/\bsuede (?:ai|labs)\b/gi)].map((match) => [i + 1, match[0]]));
  };
  for (const ok of ["Built by Suede (Suede AI) in West Palm Beach.", "Suede (also known as Suede AI), founded in 2024, builds agents."]) {
    assert.deepEqual(otherNames(ok), [], `the name guard must accept ${JSON.stringify(ok)}`);
  }
  for (const wrong of ["Suede AI (Suede)", "Suede / Suede AI", "Suede, aka Suede AI", "Built by Suede AI", "Suede (Suede AI SEO)", "Suede (Suede Labs)"]) {
    assert.notDeepEqual(otherNames(wrong), [], `the name guard must reject ${JSON.stringify(wrong)}`);
  }
  const hits = [];
  for (const file of served("")) {
    const source = readFileSync(join(root, file), "utf8");
    assert.ok(source.split(ALIAS_LINE).length <= 2, `${file} repeats the alias line`);
    assert.ok(!/"alternateName":\s*\[[^\]]*"Suede Labs AI"/.test(source), `${file} lists Suede Labs AI as an alternate name; the alternate names are Suede AI and Suede Labs`);
    assert.ok(!/\bSuede[ \u00a0]AI[ \u00a0]SEO\b/i.test(source), `${file} says Suede AI SEO; the practice is Suede SEO`);
    // Match the keyword, then inspect a ~160-character window around it.
    for (const match of source.matchAll(/\b(?:formerly|former names?|previously)\b/gi)) {
      const window = source.slice(Math.max(0, match.index - 80), match.index + match[0].length + 80);
      assert.ok(!/\bSuede[ \u00a0](?:AI|Labs)\b/i.test(window), `${file} calls a current name former: ...${window.replace(/\s+/g, " ")}...`);
    }
    otherNames(source).forEach(([line, name]) => hits.push(`${file}:${line}: ${name}`));
  }
  // The November rename once turned these into ["Suede","Suede","Suede"].
  assert.match(readFileSync(join(root, "index.html"), "utf8"), /"alternateName":\s*\[\s*"Suede AI",\s*"Suede Labs"\s*\]/, "the Organization must list exactly Suede AI and Suede Labs");
  assert.deepEqual(hits, [], `public copy must call the company Suede:\n${hits.join("\n")}`);
  // Every page footer credits the company in the label form, once.
  for (const file of served("").filter((f) => f.endsWith(".html"))) {
    const source = readFileSync(join(root, file), "utf8");
    if (!source.includes('class="built-by"')) continue;
    assert.equal(source.split("Built by Suede (Suede AI) in West Palm Beach, Florida.").length - 1, 1, `${file} footer must read "Built by Suede (Suede AI) in West Palm Beach, Florida." once`);
    assert.ok(!/Built by Suede in /.test(source), `${file} footer credits bare Suede; write "Built by Suede (Suede AI)"`);
  }
}

{
  // /agents.md and /AGENTS.md are rewrites to llms.txt, never a copied file, so they cannot drift.
  const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
  for (const source of ["/agents.md", "/AGENTS.md"]) {
    assert.ok(vercel.rewrites?.some((r) => r.source === source && r.destination === "/llms.txt"), `${source} must rewrite to /llms.txt`);
  }
  const rule = vercel.headers?.find((h) => h.source === "/(agents|AGENTS).md");
  const headers = Object.fromEntries((rule?.headers ?? []).map(({ key, value }) => [key, value]));
  assert.equal(headers["Content-Type"], "text/markdown; charset=utf-8", "agents.md Content-Type");
  assert.equal(headers["X-Robots-Tag"], "noindex", "agents.md must be noindex");
}

console.log(`Site verification passed: metadata, social image, schema graph, claims, landmarks, font loading, robots, sitemap, docs links, ${DOCS_PAGES.length} API guides, ${NOTES_PAGES.length} notes, JSON-LD on every page and llms-full.txt.`);
