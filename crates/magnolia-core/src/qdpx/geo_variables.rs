//! A document's location (geotag) as the REFI-QDA standard's variables.
//!
//! The standard has no element for a place, but every source can carry
//! values of variables ("a named attribute of a case or a source with a
//! value", §3.18). So a document's location is written as three:
//! - `Location` (Text): the place's name, e.g. "Leeds, United Kingdom";
//! - `Latitude` and `Longitude` (Float): the point, or a region's centre,
//!   in decimal degrees (WGS 84).
//!
//! Every other program reads these as ordinary document variables. The
//! variables have fixed guids, the same in every project, so Magnolia knows
//! its own on reading and never turns them into tags. The location whole
//! (with a region's outline, which no variable could hold usefully) is
//! also kept on the document's record in `magnolia-sources.json`, which is
//! what Magnolia reads it back from; the variables are the fallback, for a
//! file whose side table another program dropped.
//!
//! Surveys have no location (nor their respondents or questions).

use crate::util::{get_arr, get_str, normalize_guid};
use serde_json::{Value, json};
use std::collections::HashMap;

pub const LOCATION_GUID: &str = "E5D01FB3-E345-4FFC-AA3E-E3F4DE77FBD1";
pub const LATITUDE_GUID: &str = "73217F13-3E43-4D10-8E5F-E05ACDB556BD";
pub const LONGITUDE_GUID: &str = "AB85EA7A-4971-47B8-A864-341EB6A8028E";

/// Whether a variable is one of the three a location is written as.
pub fn is_own(guid: &str) -> bool {
    let g = normalize_guid(Some(guid));
    g == LOCATION_GUID || g == LATITUDE_GUID || g == LONGITUDE_GUID
}

/// The point of a location: its latitude and longitude, if both are
/// numbers in range.
fn point_of(location: &Value) -> Option<(f64, f64)> {
    let lat = location.get("lat")?.as_f64()?;
    let lon = location.get("lon")?.as_f64()?;
    ((-90.0..=90.0).contains(&lat) && (-180.0..=180.0).contains(&lon)).then_some((lat, lon))
}

/// A document's location, if it has one it may have: not on a survey, and
/// with a usable point.
pub fn location_of(source: &Value) -> Option<&Value> {
    if get_str(source, "sourceType") == Some("survey") {
        return None;
    }
    source.get("location").filter(|l| point_of(l).is_some())
}

/// What a project's locations write as variables.
#[derive(Default)]
pub struct GeoVariables {
    /// `<Variable>`s: the three, when any document has a location.
    pub variables: Vec<Value>,
    /// Values on each document, by its guid (normalized).
    pub on_document: HashMap<String, Vec<Value>>,
}

impl GeoVariables {
    pub fn of(project: &Value) -> Self {
        let mut out = GeoVariables::default();
        for s in get_arr(project, "sources") {
            let Some(loc) = location_of(s) else { continue };
            let (lat, lon) = point_of(loc).unwrap();
            let name = get_str(loc, "name").unwrap_or("").trim();
            let mut values = Vec::new();
            if !name.is_empty() {
                values.push(json!({ "variableGuid": LOCATION_GUID, "textValue": name }));
            }
            values.push(json!({ "variableGuid": LATITUDE_GUID, "floatValue": lat }));
            values.push(json!({ "variableGuid": LONGITUDE_GUID, "floatValue": lon }));
            out.on_document.insert(normalize_guid(get_str(s, "guid")), values);
        }
        if !out.on_document.is_empty() {
            out.variables = vec![
                json!({ "guid": LOCATION_GUID, "name": "Location", "typeOfVariable": "Text",
                        "description": "The place this document is about or was made in." }),
                json!({ "guid": LATITUDE_GUID, "name": "Latitude", "typeOfVariable": "Float",
                        "description": "Latitude of the document's location (or its region's centre), in decimal degrees (WGS 84)." }),
                json!({ "guid": LONGITUDE_GUID, "name": "Longitude", "typeOfVariable": "Float",
                        "description": "Longitude of the document's location (or its region's centre), in decimal degrees (WGS 84)." }),
            ];
        }
        out
    }
}

/// The variables a location is read from: Magnolia's own three, or, in a
/// file without them, a project's own variables named for them (see
/// [`LocationVariables::named`]).
pub struct LocationVariables {
    pub location: Option<String>,
    pub latitude: String,
    pub longitude: String,
}

impl LocationVariables {
    /// Magnolia's own three.
    pub fn own() -> Self {
        LocationVariables {
            location: Some(LOCATION_GUID.to_string()),
            latitude: LATITUDE_GUID.to_string(),
            longitude: LONGITUDE_GUID.to_string(),
        }
    }

    /// In a file without Magnolia's own three: one variable named Latitude
    /// (or Lat) and one named Longitude (or Lon, Lng, Long), and maybe one
    /// named Location (or Place) for the place's name: a location is read
    /// from them too, wherever they came from (another program, or a
    /// version of Magnolia without locations that kept them as tags).
    /// None if either coordinate is missing, or a name is used twice.
    pub fn named(variables: &[Value]) -> Option<Self> {
        if variables.iter().any(|v| is_own(get_str(v, "guid").unwrap_or(""))) {
            return None;
        }
        let one = |names: &[&str]| -> Result<Option<String>, ()> {
            let found: Vec<String> = variables
                .iter()
                .filter(|v| {
                    let n = get_str(v, "name").unwrap_or("").trim().to_lowercase();
                    names.contains(&n.as_str())
                })
                .filter_map(|v| get_str(v, "guid").map(|g| normalize_guid(Some(g))))
                .collect();
            match found.len() {
                0 => Ok(None),
                1 => Ok(found.into_iter().next()),
                _ => Err(()),
            }
        };
        let latitude = one(&["latitude", "lat"]).ok()??;
        let longitude = one(&["longitude", "lon", "lng", "long"]).ok()??;
        let location = one(&["location", "place"]).unwrap_or(None);
        Some(LocationVariables { location, latitude, longitude })
    }

    /// The variables' guids.
    pub fn guids(&self) -> Vec<String> {
        let mut g = vec![self.latitude.clone(), self.longitude.clone()];
        g.extend(self.location.clone());
        g
    }

    /// Read: a location from a document's own variable values, for a
    /// document whose record in the side table doesn't have one. A point,
    /// since the values carry no outline. None without both coordinates.
    pub fn location_from(&self, values: &[Value]) -> Option<Value> {
        let of = |guid: &str| values.iter().find(|v| normalize_guid(get_str(v, "variableGuid")) == guid);
        // A number, or text that is one (another program's Text variable).
        let float = |guid: &str| {
            let v = of(guid)?;
            v.get("floatValue")
                .and_then(Value::as_f64)
                .or_else(|| v.get("integerValue").and_then(Value::as_f64))
                .or_else(|| get_str(v, "textValue").and_then(|t| t.trim().parse::<f64>().ok()))
        };
        let lat = float(&self.latitude)?;
        let lon = float(&self.longitude)?;
        let name = self
            .location
            .as_deref()
            .and_then(of)
            .and_then(|v| get_str(v, "textValue"))
            .map(str::trim)
            .filter(|n| !n.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| format!("{lat:.5}, {lon:.5}"));
        let loc = json!({ "kind": "point", "name": name, "lat": lat, "lon": lon });
        point_of(&loc).is_some().then_some(loc)
    }
}

/// Read: a location from a document's values of Magnolia's own three.
pub fn location_from_values(values: &[Value]) -> Option<Value> {
    LocationVariables::own().location_from(values)
}
