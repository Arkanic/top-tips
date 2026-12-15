# top-tips
Top tips, fun facts, and helpful hints for living in this universe

As it turns out, the captioned thumbnail boxes on Wikipedia look suspiciously like loading screen tooltips. Using the parser, you can stream all of Wikipedia to get all the facts (3,681,606 as of December 2026) and filter them into an sqlite database, and then point the serve project to it to host it on a web interface.

## Install
`npm i` inside both the parser and serve folders. Parser has an xml parser library and sqlite, Serve has express and sqlite as dependencies.

## Usage
To parse wikipedia, run `node index.js <URL>` inside the parser folder, with URL being the link to the .xml.bz2 wikimedia dump you want to parse. I used [The main English Wikimedia Content Dump](https://dumps.wikimedia.org/other/mediawiki_content_current/enwiki/), parsing each content dump seperately and joining the databases together afterward.

To run the web thingymabob,  run `node index.js <PATH TO DATABASE THAT YOU CREATED>` inside the serve folder.

### Can I just have the database thing? I dont want to download all of Wikipedia
Raise a Github issue, ill find some place to host the database that I generated. It's about 400MB in total.