import {spawn} from "node:child_process";
import {Readable} from "node:stream";
import {SaxesParser} from "saxes";
import Database from "better-sqlite3";

const SaveInterval = 100000;

if(process.argv.length < 3) {
    console.error("please specify a .xml.bz2 url to begin parse");
    process.exit(1);
}
const DataUrl = process.argv[2];
const DbFile = (DataUrl.split("/")[DataUrl.split("/").length - 1]).split(".")[0] + ".db"; // file name .db

const db = new Database(DbFile);
db.exec("CREATE TABLE IF NOT EXISTS facts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body BLOB)");
const insert = db.prepare("INSERT INTO facts (title, body) VALUES (?, ?)");

function extractFacts(wikitext) {
    const text = wikitext.replace(
        /<!--[\s\S]*?-->|<ref\b[^>]*\/>|<ref\b[^>]*>[\s\S]*?<\/ref>/gi, "");

    const start = /\[\[\s*(?:File|Image)\s*:/gi;
    const results = [];

    while(start.exec(text)) {
        const token = /\[\[|\]\]|\{\{|\}\}|\|/g;
        token.lastIndex = start.lastIndex;
        const parts = [];
        let depth = 1, from = start.lastIndex, t;

        while(depth && (t = token.exec(text))) {
            const s = t[0];
            if(s === "[[" || s === "{{") depth++;
            else if(s === "]]" || s === "}}") depth--;

            if(depth === 0 || (depth === 1 && s === "|")) {
                parts.push(text.slice(from, t.index).trim());
                from = token.lastIndex;
            }
        }
        if(depth) continue; // unclosed

        const [filename, ...params] = parts;
        if(!params.some((p) => /^(thumb|thumbnail)(\s*=.*)?$/i.test(p))) continue;

        const option = /^(thumb|thumbnail|left|right|center|centre|none|border|upright.*|\d*x?\d+\s*px|(alt|link|lang|page|class|upright|thumb|thumbnail)\s*=.*)$/is;
        const raw = params.filter((p) => p && !option.test(p)).pop();
        if(!raw) continue;

        const caption = raw
            .replace(/\[\[(?:[^\[\]|]*\|)?([^\[\]]*)\]\]/g, "$1") // [[a|b]] -> b
            .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1")      // [url text] -> text
            .replace(/"{2,}/g, "")                                // bold, italics
            .replace(/&nbsp;/g, " ")
            .trim();

        results.push({filename, caption});
    }
    return results;
}

let factsCounted = 0;
let articlesCounted = 0;
let lastSaved = 0;
let downloaded = 0;
db.exec("BEGIN");
async function processText(bytes, title) {
    const facts = extractFacts(bytes);
    articlesCounted++;
    factsCounted += facts.length;

    for(const fact of facts) {
        insert.run(fact.filename, fact.caption);
    }
    console.log(`${(downloaded / 1000 / 1000).toFixed(2)}MB: ${factsCounted}/${articlesCounted}: ${title}`);

    if(factsCounted - lastSaved >= SaveInterval) {
        console.log("Writing to database....");
        db.exec("COMMIT; BEGIN");
        lastSaved = factsCounted;
    }
}

const res = await fetch(DataUrl);
if(!res.ok) throw new Error(`HTTP ${res.status}`);

const bz = spawn("bzcat", { stdio: ["pipe", "pipe", "inherit"]});
Readable.fromWeb(res.body)
    .on("data", (chunk) => downloaded += chunk.byteLength)
    .on("error", (e) => {
        console.error(e);
        process.exit(1);
    })
    .pipe(bz.stdin);
bz.stdout.setEncoding("utf8");

const parser = new SaxesParser();
let buf = "", page = {}, ready = [];
parser.on("opentag", ({ name }) => {
    buf = "";
    if (name === "page") page = {};
    if (name === "redirect") page.redirect = true;
});
parser.on("text", (t) => { buf += t; });
parser.on("closetag", ({ name }) => {
    if (["title", "ns", "text"].includes(name)) page[name] = buf;
    if (name === "page" && page.ns === "0" && !page.redirect) ready.push(page);
    buf = "";
});

for await (const chunk of bz.stdout) {
    parser.write(chunk);
    for (const p of ready) await processText(p.text, p.title);
    ready = [];
}
parser.close();
db.exec("COMMIT");