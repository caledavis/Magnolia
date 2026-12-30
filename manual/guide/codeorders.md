# Code Orders

The Code Orders tool allows you to see the order in which codes appear in each document. Each document is drawn as a strip, running from its beginning on the left to its end on the right. Coloured blocks show where each code appears along the way.

Think of it as a timeline for each document. It is particularly useful for interviews, where you can see whether a topic comes up early, late, or keeps returning.

**To open Code Orders:**

1. Click the `Analyse` tab in the ribbon.

2. Click `Code Orders`.

The tool contains:
- The [Document Selector](/guide/documentselector)
- The [Grouped by](/guide/grouping) function

## Adding codes

**To add codes to the visualisation:**

1. Drag the codes from the Code Browser into the `Code Orders` box.

2. Each code is shown in its own colour on every document's strip.

3. To remove a code, click the `×` on its label above the visualisation.

## Reading the results

Each row is one document. The further right a block sits, the later in the document that code appears.

<figure>
     <img src="./images/CodeOrders.png" alt="The Code Orders visualisation.">
     <figcaption>Four codes across every document in the project.</figcaption>
</figure>

If you have used [Grouped by](/guide/grouping) to group documents by tag, the tagged documents are placed end to end on a single strip.

<figure>
     <img src="./images/CodeOrdersGrouped.png" alt="The Code Orders visualisation, grouped by tag.">
     <figcaption>The same codes, grouped by the Student type tag category.</figcaption>
</figure>

Hover over a block to see the code's name and where it sits in the document, as a percentage of the way through.

## Excluding uncoded segments

Tick `Exclude Uncoded Segments` to close the gaps between the blocks, so that each strip shows only its coded segments. They stay in the same order, and keep their lengths relative to one another. This is useful for comparing the order of codes when only a small part of each document has been coded.

<figure>
     <img src="./images/CodeOrdersCoded.png" alt="Code Orders without the uncoded segments.">
     <figcaption>The same documents, without their uncoded segments.</figcaption>
</figure>

::: info
A segment counts as uncoded if none of the codes *in the analysis* have been applied to it. Hovering over a block still tells you where it sits in the whole document.
:::

## Exploring the results

Click a block to see the selections coded with that code in that document. The selections appear in the Query Results pane.

## Saving and exporting

You can save the analysis by clicking `Save Analysis`. It appears in the Saved Analyses Panel. If you make changes later, click `Update Analysis` to save them.

You can export the visualisation as an image by clicking `Export SVG`.

You can also add the analysis to a [Report](/guide/reports) by dragging it from the Saved Analyses Panel into the report.
