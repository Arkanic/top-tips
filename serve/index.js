import express from "express";
import Database from "better-sqlite3";
import fs from "fs";

const FactDatabasePath = process.argv.length > 2 ? process.argv[2] : "facts.db";
const db = new Database(FactDatabasePath);
const FactsCount = db.prepare("SELECT COUNT(*) AS count FROM facts").get().count;
const factfind = db.prepare("SELECT * FROM facts WHERE id = ?");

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
function fillTemplate(fact) {
    const html = factTemplate
        .replaceAll("{{titletext}}", (["Fact", "Tip", "Hint"])[Math.floor(Math.random() * 3)])
        .replaceAll("{{factid}}", commaNum(fact.id))
        .replaceAll("{{factidraw}}", fact.id)
        .replaceAll("{{facttext}}", formatWikiText(fact.body))
        .replaceAll("{{factimage}}", `http://commons.wikimedia.org/wiki/Special:FilePath/File:${fact.title}?width=500`);

    return html;
}

const app = express();

app.get("/", (req, res) => {
    const fact = randomFact();

    console.log(`Fact #${commaNum(fact.id)} delivered`);

    res.send(fillTemplate(fact));
});

app.get("/fact/:fact", (req, res) => {
    const {fact} = req.params;
    const f = fetchFact(fact);
    if(f == undefined) {
        console.log(`Permalinked fact #${commaNum(fact)} delivered.`);
        res.status(404).send();
    } else {
        console.log(`Invalid fact "${fact}" not delivered.`);
        res.send(fillTemplate(f));
    }
});

app.use(express.static("public"));

app.all("/{*splat}", (req, res) => {
    res.status(404).redirect("/");
});

app.listen(process.env.PORT || "8080");