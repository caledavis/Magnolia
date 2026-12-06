# Locations

The `Edit Location` tool allows you to record where a document comes from, or what place it is about. Think of it as pinning each interview, photo or field note to a map. You can then use the [Document Selector](/guide/documentselector#locations) to analyse only the documents from a particular place.

Every kind of document can have a location, including each note in a [notebook](/guide/notes). Surveys, and their questions and respondents, cannot.

A document has one location, which is either:

| Location | What it is | Example |
| --- | --- | --- |
| Point | A single spot on the map, such as an address. | 1 George Street, Brisbane |
| Region | A whole area, with its boundary. | Brisbane, or Queensland |

::: info
The map and place search come from [OpenStreetMap](https://www.openstreetmap.org), so `Edit Location` needs an internet connection. Only the place you type (or the spot you click) is sent: never your documents or anything else about your project.
:::

## Giving a document a location

**To give a document a location:**

1. Right-click the document in the Document Browser and click `Edit Location...`;

2. Type an address or the name of a place in the search box and press `Enter` or click `Search`. Places marked `Region` will select a whole area, while places marked `Point` select a single spot;

3. Click the place you want. Its outline (or a dot) appears on the map; or,

4. Click anywhere on the map to put a point there. Magnolia looks up the address and names the location after it; and,

5. Click `Save`.

<figure>
     <img src="./images/LocationEdit.png" alt="Giving an interview the region of Brisbane.">
     <figcaption>Giving an interview the region of Brisbane.</figcaption>
</figure>

<figure>
     <img src="./images/LocationPoint.png" alt="A point placed by clicking the map, named after its address.">
     <figcaption>A point placed by clicking the map, named after its address.</figcaption>
</figure>

::: tip
If a search finds several places with the same name, add the state or country: for example, `Brisbane, Australia`.
:::

A pin appears beside every document that has a location. Hover over it to see the location, or click it to change it.

<figure>
     <img src="./images/LocationPin.png" alt="An interview with a location in the Document Browser.">
     <figcaption>An interview with a location in the Document Browser.</figcaption>
</figure>

## Seeing query results on a map

Once your documents have locations, you can see where the results of any query come from.

**To see query results on a map:**

1. Run a query, or click a number in an analysis tool, so that its results are shown in the Query Results pane.

2. Click `Show Map` in the Query Results pane.

3. A map opens in its own window, with a dot for each place the results come from. It also says how many results have a location, and how many don't.

Nearby dots merge into one when the map is zoomed out, showing how many documents it holds; they part again as you zoom in. Click a dot to zoom in to it and see its place and its documents. Click a document to go to its results in the Query Results pane. The map follows the Query Results pane: run another query, and it shows the new results.

You can also add the map to a [Report](/guide/reports): tick `Include Map` on a saved query in the report.

## Removing a location

**To remove a document's location:**

1. Right-click the document in the Document Browser and click `Edit Location...`, or click its pin;

2. Click `Remove Location`; and,

3. Click `Save`.

## Locations in project files

Magnolia saves each location in your project file in the way the REFI-QDA standard allows, as three of the document's variables: `Location` (the place's name), `Latitude` and `Longitude`. Other qualitative analysis programs that open your project will show these as the document's variables.

A region's boundary is also saved, so that you can select documents by region without an internet connection.

If you open a project from another program whose documents have variables named `Latitude` and `Longitude` (and, optionally, `Location`), Magnolia uses them as the documents' locations.

::: tip
Without an internet connection, `Edit Location` shows a notice instead of the map. Your documents keep their locations, and the Document Selector can still select documents by them.
:::
