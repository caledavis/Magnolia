# Relationships

The Relationships tool allows you to map the relationships between different things in your project. You place items on a canvas, draw connections between them, and add your own notes.

Unlike most other QDA software, Magnolia allows you to map relationships between everything. You are not limited to just codes! You can drag documents, codes, memos, queries, analyses, and more onto the canvas. Everything is interactive: double clicking on something then takes you to that thing.

Think of it as a pinboard, where you can pin up documents, codes and quotes, and run string between them to show how they are connected.

<figure>
     <img src="./images/Relationships.png" alt="A relationship map.">
     <figcaption>A relationship map with codes, a quote, memos, a saved query and a heading.</figcaption>
</figure>

**To open Relationships:**

1. Click the `Analyse` tab in the ribbon.

2. Click `Relationships`.

## Adding items

**To add an item to the map:**

1. Drag it onto the canvas from:
   1. The Document Browser (documents, tags, folders, and survey respondents and questions);
   2. The Code Browser (codes);
   3. The Saved Queries Panel (saved queries);
   4. The Saved Analyses Panel (saved analyses);
   5. The Saved Memos Panel or the Saved Quotes Panel (memos and quotes); or,
   6. The Query Results pane (individual query results).

2. The item appears on the canvas as a box. To move it, drag it by its header.

Documents show the same icon as in the Document Browser. An image shows a preview of the picture.

To add a memo straight onto the map, right-click on the canvas and choose `Add Memo`. Right-clicking on an item and choosing `Add Memo` attaches the memo to that item.

## Adding text

**To add text to the map:**

1. Click the `Add Text` button in the toolbar.

2. Click on the canvas where you would like the text to go.

3. Type your text. You can format it using the toolbar: headings, bold, italics, underline, lists, alignment and colour.

## Connecting items

**To connect two items:**

1. Click and drag from the body of an item (or the connector on the right of a text box) to another item.

2. Let go, and a line connects the two.

Click the end of a line to add or remove an arrowhead.

To give a line a label, such as "causes" or "contradicts", hover over it and click the `+` that appears in the middle. Click an existing label to change it.

## Connecting a code to its subcodes

If you drag a code onto the map together with some of its subcodes, Magnolia asks whether to connect them. Click `Yes`, and each subcode is connected to its parent code and the codes are arranged as a tree: the parent code on the left, with its subcodes in a column to its right.

<figure>
     <img src="./images/RelationshipsSubcodes.png" alt="Financial Pressure connected to four of its subcodes.">
     <figcaption>Financial Pressure, dragged onto the map with four of its subcodes and connected to them.</figcaption>
</figure>

**To connect a code to its subcodes:**

1. In the Code Browser, select the code and the subcodes you want (hold down `Cmd` on a Mac, or `Ctrl` on Windows and Linux, and click each one).

2. Drag them onto the canvas.

3. Magnolia asks whether to connect the subcodes to the code. Click `Yes`; or,

   <figure>
     <img src="./images/RelationshipsSubcodesQuestion.png" alt="The question: Connect subcodes to Financial Pressure?">
     <figcaption>Magnolia asks whether to connect the subcodes.</figcaption>
   </figure>

4. Click `No` to place them on the map without connecting them.

If you drag several codes with their subcodes at once, Magnolia asks `Connect parent codes to subcodes?`, and each family becomes a tree of its own. Subcodes of subcodes go a column further to the right. Any code you drag with them that has no parent or subcode among them is placed underneath, without a connection.

::: tip
In a language written right to left, such as Arabic or Hebrew, the tree runs the other way: the parent code on the right and its subcodes to its left.
:::

## Tidying the map

The `Tidy Layout` button at the end of the toolbar arranges everything on the map. Each group of connected items becomes a tree, starting from the item its connections come from, and the items that aren't connected to anything are placed in rows underneath. The map starts where it was, so nothing moves off the screen.

<figure>
     <img src="./images/RelationshipsTidyLayout.png" alt="A map after Tidy Layout.">
     <figcaption>A map after <code>Tidy Layout</code>: two groups of connected items as trees, and an interview that isn't connected to anything underneath.</figcaption>
</figure>

::: info
`Tidy Layout` can't be undone. If you have saved the map, `Discard Changes` takes it back to how it was when you last saved it.
:::

## Working with the map

Everything on the map stays connected to your project. Double-click an item to go to it:

| Item | Double-clicking it |
| --- | --- |
| Document | Opens the document |
| Code | Shows every selection coded with the code |
| Saved query | Runs the query |
| Quote or query result | Opens the document at that passage |
| Memo | Opens the memo |
| Tag or folder | Selects its documents in the Document Browser |
| Saved analysis | Opens the analysis |

## Saving and exporting

You can save the map by clicking `Save Analysis`. It appears in the Saved Analyses Panel. If you make changes later, click `Update Analysis` to save them.

You can export the map as an image by clicking the export button in the toolbar. The map is saved as an `.svg` file.

You can also add the map to a [Report](/guide/reports) by dragging it from the Saved Analyses Panel into the report.
