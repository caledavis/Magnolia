# Results in Documents

The Results in Documents tool allows you to see how many results your saved queries find in each document. Saved queries make up the columns of the table, and documents make up the rows.

Think of it as Codes in Documents for queries: instead of asking "where does this code appear?", it asks "where does this query find something?".

**To open Results in Documents:**

1. Click the `Analyse` tab in the ribbon.

2. Click `Results in Documents`.

The tool contains the [Grouped by](/guide/grouping) function.

## Adding queries

**To add queries to the table:**

1. Drag the saved queries from the Saved Queries Panel into the `Results` box.

2. Each query appears as a column in the table.

3. To remove a query, click the `×` above its name.

The rows are the documents where at least one of your queries finds a result. Each query searches the documents set in its own [Document Selector](/guide/documentselector), so to change which documents a query searches, edit the query itself.

::: tip
Only saved queries can be added. You can save a query by clicking `Save Query` in the Query Results pane.
:::

## Reading the results

Each cell shows how many results that query finds in that document (or group of documents). The `Total` column shows how many results each query finds across the table, and the `Total` row adds up each column. A document in more than one group appears in each of their columns, but its results are only counted once in the `Total` column. The `% of Total` column shows each row's total as a percentage of the grand total. The `Total` row also shows how many documents the table covers.

<figure>
     <img src="./images/ResultsInDocumentsNumeric.png" alt="The results table.">
     <figcaption>The results table, with three saved queries and the documents grouped by the Student type tag category.</figcaption>
</figure>

You can change how the results are displayed using the buttons above the table. The first set of buttons chooses how the results are shown, and the second chooses what each cell counts. The highlighted buttons show the current choice.

| Button | Output |
| --- | --- |
| `Table` | Shows the results as numbers. This is the default. |
| `Visual` | Shows each cell as a coloured square, sized and shaded by its count. |
| `Sankey` | Shows the table as a Sankey diagram, with query results flowing into documents. |
| `Map` | Shows where the documents each query finds come from, on a map. See [Map view](#map-view). |
| `Counts` | Shows how many results each query finds in each cell. This is the default. |
| `Binary` | Shows `1` if the query finds anything in that document and `0` if it does not. You can use it with `Table`, `Visual` or `Sankey`. |

<figure>
     <img src="./images/ResultsInDocumentsVisual.png" alt="The results in Visual view.">
     <figcaption>The Visual view.</figcaption>
</figure>

<figure>
     <img src="./images/ResultsInDocumentsBinary.png" alt="The results in Binary view.">
     <figcaption>The Binary view.</figcaption>
</figure>

<figure>
     <img src="./images/ResultsInDocumentsSankey.png" alt="The results in Sankey view.">
     <figcaption>The Sankey view.</figcaption>
</figure>

## Map view

The `Map` view shows the documents each query finds on a map, at their [locations](/guide/locations). Think of it as asking "where do these results come from?". Each query has its own colour, shown in the key above the map, along with how many of its documents are on the map. The line below the key tells you how many of the table's documents have a location, and how many do not.

<figure>
     <img src="./images/ResultsInDocumentsMap.png" alt="The results in Map view.">
     <figcaption>The Map view, with two saved queries: interviewees who think Queensland will win State of Origin, and those who think New South Wales will.</figcaption>
</figure>

Each place is marked with a dot in the colours of the queries that find something there. Where more than one query finds documents at the same place, the dot is split between their colours. A number beside a dot shows how many documents are at that place.

**To see the documents at a place:**

1. Click its dot. The map zooms in, and a list opens showing each query's documents at that place, with the number of results in brackets; and,

2. Click a document's name to run that query in that document. The results appear in the Query Results pane.

<figure>
     <img src="./images/ResultsInDocumentsMapPopup.png" alt="The documents at Indooroopilly, Brisbane.">
     <figcaption>The documents each query finds in Indooroopilly, Brisbane: three interviewees back Queensland, and one backs New South Wales.</figcaption>
</figure>

Drag the map to move around it, and scroll or use the `+` and `−` buttons to zoom in and out.

### Groups on the map

When you use [Grouped by](/guide/grouping), the groups appear in a `Groups` pane beside the map, each with how many of its documents are on the map. Each document's groups are also listed beside it when you click a dot.

**To show only some groups:**

1. Untick the groups you do not want to see. Their documents are removed from the map, and the key's counts change to match; and,

2. Tick them again to bring them back.

Every group is ticked to begin with. The map stays where it is as you tick and untick groups, so you can compare them at the same place.

<figure>
     <img src="./images/ResultsInDocumentsMapGroups.png" alt="The Map view with the Groups pane.">
     <figcaption>The Map view grouped by the Student type tag category.</figcaption>
</figure>

::: info
Only documents with a location appear on the map. You can give a document a location with [Edit Location](/guide/locations). Like `Edit Location`, the map needs an internet connection.
:::

::: tip
In the High Contrast theme, the map is black, with white borders and place names, and the queries use brighter colours that are easy to tell apart.
:::

## Exploring the results

Click any cell with a count above zero to run that query in that document. The results appear in the Query Results pane.

- Clicking the `Total` at the bottom of a query's column runs that query across every document in the table.
- Clicking the `Total` at the end of a document's row runs all of the queries together in that document.

## Saving and exporting

You can save the analysis by clicking `Save Analysis`. It appears in the Saved Analyses Panel. If you make changes later, click `Update Analysis` to save them.

You can export the table as a spreadsheet by clicking `Export CSV`.

You can also add the analysis to a [Report](/guide/reports) by dragging it from the Saved Analyses Panel into the report.
