"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../core.js");

function sample() {
  const goals = [
    { id:"a", name:"License", start:"2024-01-01", end:"2024-12-31", target:500 },
    { id:"b", name:"Specialty", start:"2024-02-29", end:"2025-12-31", target:150 }
  ];
  const course = (id,date,amount,goals) => ({ id, title:"Education " + id, provider:"Example, Inc.",
    topic:"Care coordination", note:"", date, amount, proof:id === "two", goals });
  return { ...C.empty(), goals, courses:[
    course("one","2024-01-01",25,["a","b"]),
    course("two","2024-02-29",125,["a","b"]),
    course("three","2024-12-31",75,["a"]),
    course("four","2025-01-01",50,["a","b"])
  ] };
}
test("fractional hours add exactly", () => {
  assert.equal(C.units(".1") + C.units("0.2"), C.units("0.30"));
  assert.equal(C.hours(125), "1.25");
  assert.equal(C.units(" 2 "), 200);
  assert.equal(C.units("9999.99"),999999);
});
test("rejects nonpositive, ambiguous and overprecise hours", () => {
  for (const input of ["", ".", 0, -1, "2h","0.001","1e2","1,5", "10000",NaN]) {
    assert.throws(() => C.units(input));
  }
});
test("accepts leap days and rejects impossible dates", () => {
  assert.ok(C.dateOK("2024-02-29"));
  for (const d of ["2023-02-29", "2024-04-31", "2024-01-00", "03/28/2025", null]) assert.ok(!C.dateOK(d));
});
test("uses the local calendar and constant-length calendar days across DST", () => {
  assert.equal(C.today(new Date(2024, 0, 3, 23, 59)), "2024-01-03");
  assert.equal(C.days("2024-03-09", "2024-03-11"), 2);
  assert.equal(C.days("2024-11-04", "2024-11-02"), -2);
});
test("cycle bounds are inclusive and an assignment is required", () => {
  const d = sample();
  assert.deepEqual(C.select(d,d.goals[0]).map(c=>c.id), ["one","two","three"]);
  assert.deepEqual(C.select(d,d.goals[1]).map(c=>c.id), ["two","four"]);
});
test("overlapping goals count a course just once in the full log", () => {
  const d = C.validate(sample());
  assert.deepEqual(C.summary(C.select(d)),{total:275,count:4,missing:3,percent:null,remaining:null});
  assert.deepEqual(C.summary(C.select(d,d.goals[0]),d.goals[0]),{total:225,count:3,missing:2,percent:45,remaining:275});
});
test("progress caps at 100% while preserving extra hours", () => {
  const d = sample(), g = d.goals[1];
  assert.deepEqual(C.summary(C.select(d,g),g),{total:175,count:2,missing:1,remaining:0,percent:100});
  assert.equal(C.summary([{amount:149}],g).percent,99);
  assert.equal(C.summary([],g).remaining,150);
});
test("filters across fields and sorts without reordering the source", () => {
  const rows = sample().courses;
  rows[0].note = "Unique note";
  assert.equal(C.filter(rows,"uNIQUE").length,1);
  assert.equal(C.filter(rows,"example","missing").length,3);
  assert.equal(C.filter(rows,"coordination","saved")[0].id,"two");
  assert.equal(C.filter(rows,"", "any","hours")[0].id,"two");
  assert.equal(C.filter(rows)[0].id,"four");
  assert.equal(rows[0].id,"one");
});
test("deleting a goal keeps all entries and other assignments", () => {
  const d = sample();
  const next = C.validate(C.remove(d, "goals", "a"));
  assert.equal(next.courses.length,4);
  assert.deepEqual(next.courses[1].goals,["b"]);
  assert.deepEqual(d.courses[1].goals,["a","b"]);
  assert.deepEqual(next.courses[2].goals,[]);
});
test("deleting a course changes both overlapping totals", () => {
  const d = C.remove(sample(),"courses","two");
  assert.deepEqual(d.goals.map(g => C.summary(C.select(d,g),g).total),[100,50]);
});
test("a backup round trip preserves all known data", () => {
  const d = sample();
  d.courses[1].note = "日本語 • certificate #27";
  assert.deepEqual(C.parseBackup(JSON.stringify(d)),d);
  assert.deepEqual(C.parseBackup(JSON.stringify(C.empty())),C.empty());
});
test("rejects damaged, oversized and unrelated backups", () => {
  for (const text of ["null","[]","{}",'{"version":2}',"broken"," ".repeat(C.maxBytes+1)]) {
    assert.throws(()=>C.parseBackup(text));
  }
});
test("rejects invalid records, duplicate IDs, bad assignments and backward cycles", () => {
  for (const patch of [ {amount:-15}, {amount:2.5}, {goals:["x"]}, {goals:["a","a"]},
    {title:" "}, {proof:"yes"}, {id:"two"}, {id:'x"'}, {date:"2024-02-30"}, {provider:"x".repeat(101)} ]) {
    const d = sample();
    Object.assign(d.courses[0],patch);
    assert.throws(()=>C.validate(d));
  }
  for (const patch of [ {target:0}, {start:"2026-12-20"}, {name:"SPECIALTY"}, {id:"b"} ]) {
    const d = sample();
    Object.assign(d.goals[0],patch);
    assert.throws(()=>C.validate(d));
  }
});
test("CSV quotes commas and newlines and neutralizes spreadsheet formula prefixes", () => {
  const d = sample();
  const c = d.courses[0];
  c.title = '=HYPERLINK("test")';
  c.note = "line 1\nline 2";
  c.topic = " +100";
  const csv = C.csv([c],d.goals);
  assert.ok(csv.includes('""test""'));
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes("' +100"));
  assert.ok(csv.includes('"Example, Inc."'));
  assert.ok(csv.includes('"line 1\nline 2"'));
  assert.ok(csv.includes('"License"'));
  assert.ok(!csv.includes("Specialty"));
});
test("imports the original cycle, keeping outside courses in the full log", () => {
  const original = { version:1, cycle:{label:"Example", start:"2024-01-01",end:"2025-01-01",goal:12.5},
    courses:[
      {id:"p",title:"Prior",provider:"A",completed:"2023-12-31",credit:0.45,proof:true},
      {id:"q",title:"Current",provider:"B",completed:"2024-02-29",credit:2.75,proof:false}
    ] };
  const d = C.parseBackup(JSON.stringify(original));
  assert.equal(d.goals[0].target,1250);
  assert.equal(C.summary(C.select(d,d.goals[0])).total,275);
  assert.equal(C.summary(d.courses).total,320);
  assert.deepEqual(C.parseBackup(JSON.stringify(d)), d);
  original.cycle = null;
  assert.equal(C.parseBackup(JSON.stringify(original)).goals.length,0);
  original.courses[0].credit = -10;
  assert.throws(()=>C.parseBackup(JSON.stringify(original)));
});
test("portable HTML matches the source and has no dependency on sibling files", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const bundle = require("../build.js")();
  assert.equal(fs.readFileSync(path.join(__dirname,"../Nurse-CE-Tracker.html"),"utf8"),bundle);
  assert.doesNotMatch(bundle, /<script src=|<link rel="stylesheet"/);
  new (require("node:vm").Script)(bundle.split("<script>")[1].split("</script>")[0]);
});
