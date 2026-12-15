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

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

function formatWikiText(text) {
    let formatted = String(text);
    formatted = formatted.replace(/\{\{([^{}]*)\}\}/g, (_, content) =>
        content.split("|").pop().trim());
    return escapeHTML(formatted);
}

const app = express();

const factTemplate = fs.readFileSync("template/fact.html").toString();

app.get("/", (req, res) => {
    const fact = randomFact();

    const html = factTemplate
        .replaceAll("{{titletext}}", (["Fact", "Tip", "Hint"])[Math.floor(Math.random() * 3)])
        .replaceAll("{{factid}}", fact.id)
        .replaceAll("{{facttext}}", formatWikiText(fact.body))
        .replaceAll("{{factimage}}", `http://commons.wikimedia.org/wiki/Special:FilePath/File:${fact.title}?width=500`);

    res.send(html);
});

app.use(express.static("public"));
app.listen("8080");