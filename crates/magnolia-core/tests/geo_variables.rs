//! A document's location written as the standard's variables
//! (geo_variables.rs): the file says what it should and validates, the
//! location reads back whole, the variables aren't read as tags, and a file
//! that kept only the variables still gives the point.
mod common;
use common::*;
use magnolia_core::qdpx::geo_variables::{LATITUDE_GUID, LOCATION_GUID, LONGITUDE_GUID};
use magnolia_core::qdpx::reader::read_qdpx;
use magnolia_core::qdpx::writer::{WriteOptions, write_qdpx};
use serde_json::{Map, Value, json};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

fn sample() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../e2e/fixture/sample.qdpx")
}

fn save(project: &Value, path: &Path) {
    let mut p = project.clone();
    let contents: Map<String, Value> = p.as_object_mut().unwrap().remove("sourceContents").and_then(|c| c.as_object().cloned()).unwrap_or_default();
    let opts = WriteOptions { app_version: "0.0.0-test", editor_name: "", ..Default::default() };
    write_qdpx(path, &mut p, &contents, &opts).unwrap();
}

fn entry(path: &Path, suffix: &str) -> String {
    let mut z = zip::ZipArchive::new(std::fs::File::open(path).unwrap()).unwrap();
    let name = (0..z.len()).map(|i| z.name_for_index(i).unwrap().unwrap().to_string()).find(|n| n.ends_with(suffix)).unwrap();
    let mut s = String::new();
    z.by_name(&name).unwrap().read_to_string(&mut s).unwrap();
    s
}

fn qde(path: &Path) -> String {
    entry(path, ".qde").lines().map(str::trim).collect()
}

fn rewrite_entry(path: &Path, name: &str, f: impl Fn(String) -> String) {
    let mut z = zip::ZipArchive::new(std::fs::File::open(path).unwrap()).unwrap();
    let mut entries: Vec<(String, Vec<u8>)> = Vec::new();
    for i in 0..z.len() {
        let mut e = z.by_index(i).unwrap();
        let mut b = Vec::new();
        e.read_to_end(&mut b).unwrap();
        let n = e.name().map(|n| n.to_string()).unwrap();
        if n == name {
            b = f(String::from_utf8(b).unwrap()).into_bytes();
        }
        entries.push((n, b));
    }
    drop(z);
    let mut w = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
    for (n, b) in entries {
        w.start_file(n, zip::write::SimpleFileOptions::default()).unwrap();
        w.write_all(&b).unwrap();
    }
    w.finish().unwrap();
}

fn region() -> Value {
    json!({
        "kind": "region",
        "name": "West Yorkshire, England, United Kingdom",
        "lat": 53.75, "lon": -1.65,
        "bbox": [-2.17, 53.52, -1.2, 53.96],
        "outline": { "type": "Polygon", "coordinates": [[[-2.17, 53.52], [-1.2, 53.52], [-1.2, 53.96], [-2.17, 53.96], [-2.17, 53.52]]] }
    })
}

/// The sample with a region on its first plain document, a point on a
/// second, and a location (which must be ignored) on its survey.
fn with_locations() -> (Value, String, String) {
    let mut project = read_qdpx(&sample(), None).unwrap();
    let sources = project["sources"].as_array_mut().unwrap();
    let mut docs = sources.iter_mut().filter(|s| s.get("sourceType").is_none_or(|t| t == "text"));
    let a = docs.next().unwrap();
    a["location"] = region();
    let a_guid = a["guid"].as_str().unwrap().to_string();
    let b = docs.next().unwrap();
    b["location"] = json!({ "kind": "point", "name": "Leeds", "lat": 53.7974, "lon": -1.5438 });
    let b_guid = b["guid"].as_str().unwrap().to_string();
    if let Some(survey) = sources.iter_mut().find(|s| s["sourceType"] == "survey") {
        survey["location"] = json!({ "kind": "point", "name": "Nowhere", "lat": 1.0, "lon": 1.0 });
    }
    (project, a_guid, b_guid)
}

fn location_of(project: &Value, guid: &str) -> Option<Value> {
    project["sources"].as_array().unwrap().iter().find(|s| s["guid"].as_str().unwrap().eq_ignore_ascii_case(guid)).and_then(|s| s.get("location").cloned())
}

#[test]
fn a_location_is_three_variables_and_reads_back_whole() {
    let dir = temp();
    let (project, a, b) = with_locations();
    let out = p(&dir, "out.qdpx");
    save(&project, &out);
    let xml = qde(&out);
    validate(&xml).unwrap();

    assert!(xml.contains(&format!(r#"<Variable guid="{LOCATION_GUID}" name="Location" typeOfVariable="Text">"#)), "{xml}");
    assert!(xml.contains(&format!(r#"<Variable guid="{LATITUDE_GUID}" name="Latitude" typeOfVariable="Float">"#)));
    assert!(xml.contains(&format!(r#"<Variable guid="{LONGITUDE_GUID}" name="Longitude" typeOfVariable="Float">"#)));
    assert!(xml.contains(&format!(r#"<VariableValue><VariableRef targetGUID="{LATITUDE_GUID}"/><FloatValue>53.7974</FloatValue></VariableValue>"#)), "{xml}");
    assert!(xml.contains("<TextValue>West Yorkshire, England, United Kingdom</TextValue>"));
    // Two documents carry values; the survey doesn't.
    assert_eq!(xml.matches(&format!(r#"<VariableRef targetGUID="{LONGITUDE_GUID}"/>"#)).count(), 2);
    assert!(!xml.contains("Nowhere"));

    let back = read_qdpx(&out, None).unwrap();
    assert_eq!(location_of(&back, &a).unwrap(), region(), "the outline comes back from the side table");
    assert_eq!(location_of(&back, &b).unwrap()["name"], "Leeds");
    // Not tags, not tag categories.
    let names: Vec<&str> = back["tagCategories"].as_array().map(|a| a.iter().filter_map(|c| c["name"].as_str()).collect()).unwrap_or_default();
    assert!(!names.iter().any(|n| ["Location", "Latitude", "Longitude"].contains(n)), "{names:?}");
    assert!(!back["sets"].as_array().unwrap().iter().any(|t| t["name"].as_str().unwrap_or("").contains("Leeds")));
    // Their descriptions are Magnolia's own: opening the file warns of
    // nothing it can't keep.
    assert!(back.get("notKept").is_none(), "{:?}", back["notKept"]);
}

#[test]
fn what_cant_be_kept_is_named() {
    let dir = temp();
    let out = p(&dir, "out.qdpx");
    save(&read_qdpx(&sample(), None).unwrap(), &out);
    let qde_name = {
        let z = zip::ZipArchive::new(std::fs::File::open(&out).unwrap()).unwrap();
        (0..z.len()).map(|i| z.name_for_index(i).unwrap().unwrap().to_string()).find(|n| n.ends_with(".qde")).unwrap()
    };
    // Another program's variable, with a description Magnolia can't keep.
    rewrite_entry(&out, &qde_name, |x| {
        x.replacen("<Variables>", r#"<Variables><Variable guid="0B1C2D3E-4F50-4A6B-8C7D-8E9FA0B1C2D3" name="Region code" typeOfVariable="Text"><Description>ISO 3166-2</Description></Variable>"#, 1)
    });
    let back = read_qdpx(&out, None).unwrap();
    assert_eq!(back["notKept"], json!({ "descriptions": 1 }));
    assert_eq!(back["notKeptNames"], json!({ "descriptions": ["Region code"] }));
}

#[test]
fn a_file_with_only_the_variables_gives_the_point() {
    let dir = temp();
    let (project, a, b) = with_locations();
    let out = p(&dir, "out.qdpx");
    save(&project, &out);
    // Another program kept the variables but dropped Magnolia's side table.
    rewrite_entry(&out, "magnolia-sources.json", |j| {
        let mut v: Value = serde_json::from_str(&j).unwrap();
        for m in v["sourceMeta"].as_array_mut().unwrap() {
            m.as_object_mut().unwrap().remove("location");
        }
        v.to_string()
    });
    let back = read_qdpx(&out, None).unwrap();
    let la = location_of(&back, &a).unwrap();
    assert_eq!(la["kind"], "point");
    assert_eq!(la["name"], "West Yorkshire, England, United Kingdom");
    assert_eq!(la["lat"], 53.75);
    assert!(la.get("outline").is_none());
    assert_eq!(location_of(&back, &b).unwrap()["lon"], -1.5438);
}

#[test]
fn no_location_writes_no_variables() {
    let dir = temp();
    let project = read_qdpx(&sample(), None).unwrap();
    let out = p(&dir, "out.qdpx");
    save(&project, &out);
    assert!(!qde(&out).contains(LOCATION_GUID));
}

#[test]
fn variables_named_latitude_and_longitude_give_the_point() {
    let dir = temp();
    let (project, a, b) = with_locations();
    let out = p(&dir, "out.qdpx");
    save(&project, &out);
    // Another program's variables: guids and descriptions of their own,
    // names in its own case, no side table.
    rewrite_entry(&out, "magnolia-sources.json", |j| {
        let mut v: Value = serde_json::from_str(&j).unwrap();
        for m in v["sourceMeta"].as_array_mut().unwrap() {
            m.as_object_mut().unwrap().remove("location");
        }
        v.to_string()
    });
    let qde_name = entry_name(&out, ".qde");
    rewrite_entry(&out, &qde_name, |x| {
        x.replace(LOCATION_GUID, "11111111-0000-0000-0000-000000000001")
            .replace(LATITUDE_GUID, "11111111-0000-0000-0000-000000000002")
            .replace(LONGITUDE_GUID, "11111111-0000-0000-0000-000000000003")
            .replace("name=\"Latitude\"", "name=\"LATITUDE\"")
            .replace("name=\"Longitude\"", "name=\"lng\"")
    });
    let back = read_qdpx(&out, None).unwrap();
    let la = location_of(&back, &a).unwrap();
    assert_eq!(la["name"], "West Yorkshire, England, United Kingdom");
    assert_eq!(la["lat"], 53.75);
    assert_eq!(location_of(&back, &b).unwrap()["lon"], -1.5438);
    // Taken in as the location: not tags as well.
    let names: Vec<&str> = back["tagCategories"].as_array().map(|c| c.iter().filter_map(|c| c["name"].as_str()).collect()).unwrap_or_default();
    assert!(!names.iter().any(|n| ["Location", "LATITUDE", "lng"].contains(n)), "{names:?}");
    let tags = serde_json::to_string(&back["sets"]).unwrap();
    assert!(!tags.contains("53.75") && !tags.contains("Leeds"), "{tags}");
    // Saved again, it's Magnolia's own three.
    let again = p(&dir, "again.qdpx");
    save(&back, &again);
    let x = qde(&again);
    assert!(x.contains(LATITUDE_GUID) && !x.contains("11111111-0000-0000-0000-000000000002"));
}

#[test]
fn a_latitude_that_isnt_one_stays_a_variable() {
    let dir = temp();
    let (project, _, _) = with_locations();
    let out = p(&dir, "out.qdpx");
    save(&project, &out);
    rewrite_entry(&out, "magnolia-sources.json", |j| {
        let mut v: Value = serde_json::from_str(&j).unwrap();
        for m in v["sourceMeta"].as_array_mut().unwrap() {
            m.as_object_mut().unwrap().remove("location");
        }
        v.to_string()
    });
    let qde_name = entry_name(&out, ".qde");
    rewrite_entry(&out, &qde_name, |x| {
        // Latitude now a word: not a location, so all of it stays.
        x.replace(LATITUDE_GUID, "11111111-0000-0000-0000-000000000002")
            .replace(LONGITUDE_GUID, "11111111-0000-0000-0000-000000000003")
            .replace(LOCATION_GUID, "11111111-0000-0000-0000-000000000001")
            .replace("<FloatValue>53.75</FloatValue>", "<TextValue>north</TextValue>")
    });
    let back = read_qdpx(&out, None).unwrap();
    assert!(back["sources"].as_array().unwrap().iter().all(|s| s.get("location").is_none()));
}

fn entry_name(path: &Path, suffix: &str) -> String {
    let z = zip::ZipArchive::new(std::fs::File::open(path).unwrap()).unwrap();
    (0..z.len()).map(|i| z.name_for_index(i).unwrap().unwrap().to_string()).find(|n| n.ends_with(suffix)).unwrap()
}

/// A file another program wrote, with its variables on Cases.
fn foreign_with_cases(case_source_ref: bool) -> String {
    let src = "AAAAAAAA-0000-0000-0000-000000000001";
    let v = |g: &str, n: &str, t: &str| format!(r#"<Variable guid="{g}" name="{n}" typeOfVariable="{t}"/>"#);
    let val = |g: &str, el: &str, x: &str| format!(r#"<VariableValue><VariableRef targetGUID="{g}"/><{el}>{x}</{el}></VariableValue>"#);
    let (la, lo, age) = ("BBBBBBBB-0000-0000-0000-000000000001", "BBBBBBBB-0000-0000-0000-000000000002", "BBBBBBBB-0000-0000-0000-000000000003");
    let source_ref = if case_source_ref { format!(r#"<SourceRef targetGUID="{src}"/>"#) } else { String::new() };
    format!(
        r#"<?xml version="1.0" encoding="utf-8"?><Project name="Foreign" origin="Other" xmlns="urn:QDA-XML:project:1.0"><Variables>{}{}{}</Variables><Cases><Case guid="CCCCCCCC-0000-0000-0000-000000000001" name="Ana">{}{}{}{source_ref}</Case></Cases><Sources><TextSource guid="{src}" name="Ana"><PlainTextContent>Hello.</PlainTextContent></TextSource></Sources></Project>"#,
        v(la, "Latitude", "Float"), v(lo, "Longitude", "Float"), v(age, "Age", "Integer"),
        val(la, "FloatValue", "53.8"), val(lo, "FloatValue", "-1.55"), val(age, "IntegerValue", "30")
    )
}

fn write_qdpx_with(path: &Path, qde: &str) {
    let mut w = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
    w.start_file("project.qde", zip::write::SimpleFileOptions::default()).unwrap();
    w.write_all(qde.as_bytes()).unwrap();
    w.finish().unwrap();
}

#[test]
fn latitude_and_longitude_kept_on_cases_are_kept() {
    // Only Cases use them (no document has a value): they aren't a
    // document's location, so they stay as the program wrote them.
    let dir = temp();
    for case_source_ref in [true, false] {
        let out = p(&dir, &format!("cases-{case_source_ref}.qdpx"));
        write_qdpx_with(&out, &foreign_with_cases(case_source_ref));
        let back = read_qdpx(&out, None).unwrap();
        let all = serde_json::to_string(&back).unwrap();
        assert!(all.contains("Latitude") && all.contains("Longitude") && all.contains("Age"), "case_source_ref {case_source_ref}: {all}");
        assert!(all.contains("53.8"), "case_source_ref {case_source_ref}: the value is lost");
    }
}
