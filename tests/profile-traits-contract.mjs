import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../portal_core.html", import.meta.url), "utf8");
assert.match(source, /class="profile-traits"/);
assert.match(source, /@media\(max-width:700px\)\{\s*\.profile-traits\{grid-template-columns:minmax\(0,1fr\)\}/);
assert.match(source, /\.profile-trait-row\{[^}]*flex-wrap:wrap/);
assert.match(source, /\.profile-trait-row \.stars\{flex:0 0 auto\}/);
const start = source.indexOf("  // Traits\n", source.indexOf("function openProfile("));
assert.ok(start > 0);
const code = source.slice(start, source.indexOf("  // Fees\n", start));
const AFF6 = ["Punctuality", "Respect", "Attentiveness", "Reliability", "Neatness", "Spirit of Teamwork"];
const PSY6 = ["Handwriting", "Reading", "Verbal Fluency/Diction", "Musical Skills", "Creative Arts", "Physical Education"];
const nodes = { "pf-aff": { innerHTML: "" }, "pf-psy": { innerHTML: "" } };
const stars = [];
const writes = [];
const context = {
  sid: "fixture-student", CLS: "jss2", TERM: "1st Term", AFF6, PSY6, DB_TRAITS: {},
  document: {
    getElementById: (id) => nodes[id],
    querySelectorAll: () => stars,
  },
  dbClassKey: (value) => value,
  dbUpsertConflict: (...args) => { writes.push(args); return Promise.resolve(); },
  showToast: () => { throw new Error("Unexpected save error"); },
};
for (const [type, traits] of [["aff", AFF6], ["psy", PSY6]]) {
  for (const trait of traits) {
    const group = [1, 2, 3, 4, 5].map((n) => ({
      getAttribute: (key) => ({ "data-tr": trait, "data-n": String(n), "data-sid": context.sid, "data-type": type })[key],
      classList: { toggle: () => {} },
    }));
    group.forEach((star) => { star.parentNode = { querySelectorAll: () => group }; stars.push(star); });
  }
}
vm.runInNewContext(code, context);
for (const id of ["pf-aff", "pf-psy"]) {
  assert.equal((nodes[id].innerHTML.match(/class="profile-trait-row"/g) || []).length, 6);
  assert.equal((nodes[id].innerHTML.match(/class="star/g) || []).length, 36); // six groups plus 30 stars
}
for (const star of stars) star.onclick();
assert.equal(writes.length, 60);
for (const trait of PSY6) assert.equal(context.DB_TRAITS[context.sid].psychomotor[trait], 5);
for (const trait of AFF6) assert.equal(context.DB_TRAITS[context.sid].affective[trait], 5);
assert.equal(writes[59][2].trait_type, "psychomotor");
console.log("Profile traits layout and unchanged rating-save contract passed");
