import express from "express";
import Database from "better-sqlite3";
import fs from "fs";

const FactDatabasePath = process.argv.length > 2 ? process.argv[2] : "facts.db";
const db = new Database(FactDatabasePath);
const FactsCount = db.prepare("SELECT COUNT(*) AS count FROM facts").get().count;
const factfind = db.prepare("SELECT * FROM facts WHERE id = ?");

const CountDatabasePath = "count.db";
const cdb = new Database(CountDatabasePath);
cdb.exec("CREATE TABLE IF NOT EXISTS count (time INTEGER PRIMARY KEY, visits INTEGER NOT NULL)");
const countInsert = cdb.prepare("INSERT INTO count (time, visits) VALUES (?, ?)");

let curCount = cdb.prepare("SELECT visits FROM count ORDER BY time DESC LIMIT 1").get()?.visits ?? 0;
cdb.exec("BEGIN");

function fetchFact(id) {
    const fact = factfind.get(id);
    return fact;
}

function randomFact() {
    let factId = Math.floor(Math.random() * FactsCount);
    return fetchFact(factId);
}

function commaNum(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

function formatWikiText(text) {
    let formatted = String(text);
    while (formatted.includes("{{")) {
        const replaced = formatted.replace(/\{\{([^{}]*)\}\}/g, (_, content) => {
            const parts = content.split("|").map((part) => part.trim()).slice(1);
            const values = parts.filter((part) => !part.includes("="));
            return values.sort((a, b) => b.length - a.length)[0] || "";
        });
        if (replaced === formatted) break;
        formatted = replaced;
    }
    return escapeHTML(formatted);
}

const factTemplate = fs.readFileSync("template/fact.html").toString();
function fillTemplate(fact, visitCount) {
    const html = factTemplate
        .replaceAll("{{titletext}}", (["Fact", "Tip", "Hint"])[Math.floor(Math.random() * 3)])
        .replaceAll("{{factid}}", commaNum(fact.id))
        .replaceAll("{{factidraw}}", fact.id)
        .replaceAll("{{facttext}}", formatWikiText(fact.body))
        .replaceAll("{{factimage}}", `http://commons.wikimedia.org/wiki/Special:FilePath/File:${fact.title}?width=500`)
        .replaceAll("{{visitcount}}", visitCount);

    return html;
}

const app = express();

app.get("/", (req, res) => {
    const fact = randomFact();
    curCount++;

    console.log(`Fact #${commaNum(fact.id)} delivered`);

    res.send(fillTemplate(fact, curCount));
});

app.get("/fact/:fact", (req, res) => {
    const {fact} = req.params;
    const f = fetchFact(fact);
    curCount++;

    if(f == undefined) {
        console.log(`Permalinked fact #${commaNum(fact)} delivered.`);
        res.status(404).send();
    } else {
        console.log(`Invalid fact "${fact}" not delivered.`);
        res.send(fillTemplate(f, curCount));
    }
});

app.use(express.static("public"));

app.all("/{*splat}", (req, res) => {
    res.status(404).sendFile("./template/404.html");
});

app.listen(process.env.PORT || "8080");

setInterval(() => {
    countInsert.run(Date.now(), curCount);
    cdb.exec("COMMIT; BEGIN");
}, 1000 * 60 * 60); // 1 hour

let countSaved = false;
function finalSaveCount() {
    if (countSaved) return;
    countInsert.run(Date.now(), curCount);
    cdb.exec("COMMIT");
    countSaved = true;
}
process.on("exit", finalSaveCount);
process.once("SIGINT", () => {
    finalSaveCount();
    process.exit(130);
});
process.once("SIGTERM", () => {
    finalSaveCount();
    process.exit(143);
});